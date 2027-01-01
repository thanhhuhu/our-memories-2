import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { firstOr404, orIfMissingParent } from '../common/db.js';
import { bucketItems, bucketSavings, bucketTodos } from '../db/schema.js';
import type {
  CreateItem,
  CreateSaving,
  CreateTodo,
  UpdateItem,
  UpdateTodo,
} from './bucket.schemas.js';

const noMemory = () => new BadRequestException('This memory does not exist');
const noWish = () => new NotFoundException('This wish does not exist');

/** Wishes and their to-buy lists are shared; money put aside belongs to the one who added it. */
@Injectable()
export class BucketService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  /** Every wish with its `todos` and `savings`. */
  async list() {
    const [items, todos, savings] = await Promise.all([
      this.db.select().from(bucketItems).orderBy(desc(bucketItems.createdAt)),
      this.db.select().from(bucketTodos).orderBy(asc(bucketTodos.createdAt)),
      this.db
        .select()
        .from(bucketSavings)
        .orderBy(asc(bucketSavings.createdAt)),
    ]);
    return items.map((item) => ({
      ...item,
      todos: todos.filter((t) => t.itemId === item.id),
      savings: savings.filter((s) => s.itemId === item.id),
    }));
  }

  async createItem(userId: string, body: CreateItem) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(bucketItems)
        .values({ ...body, createdBy: userId })
        .returning(),
      noMemory(),
    );
    this.changes.publish({
      resource: 'wish',
      op: 'create',
      row,
      actor: userId,
    });
    return { ...row, todos: [], savings: [] };
  }

  async updateItem(userId: string, id: string, patch: UpdateItem) {
    const { old, row } = await this.db.transaction(async (tx) => {
      const old = firstOr404(
        await tx
          .select()
          .from(bucketItems)
          .where(eq(bucketItems.id, id))
          .for('update'),
      );
      const [row] = await orIfMissingParent(
        tx
          .update(bucketItems)
          .set(patch)
          .where(eq(bucketItems.id, id))
          .returning(),
        noMemory(),
      );
      return { old, row };
    });
    this.changes.publish({
      resource: 'wish',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }

  async removeItem(userId: string, id: string) {
    const row = firstOr404(
      await this.db
        .delete(bucketItems)
        .where(eq(bucketItems.id, id))
        .returning(),
    );
    this.changes.publish({
      resource: 'wish',
      op: 'delete',
      row,
      actor: userId,
    });
  }

  async createTodo(userId: string, itemId: string, body: CreateTodo) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(bucketTodos)
        .values({ ...body, itemId, createdBy: userId })
        .returning(),
      noWish(),
    );
    this.changes.publish({
      resource: 'todo',
      op: 'create',
      row,
      actor: userId,
    });
    return row;
  }

  async updateTodo(userId: string, id: string, patch: UpdateTodo) {
    const { old, row } = await this.db.transaction(async (tx) => {
      const old = firstOr404(
        await tx
          .select()
          .from(bucketTodos)
          .where(eq(bucketTodos.id, id))
          .for('update'),
      );
      const [row] = await tx
        .update(bucketTodos)
        .set(patch)
        .where(eq(bucketTodos.id, id))
        .returning();
      return { old, row };
    });
    this.changes.publish({
      resource: 'todo',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }

  async removeTodo(userId: string, id: string) {
    const row = firstOr404(
      await this.db
        .delete(bucketTodos)
        .where(eq(bucketTodos.id, id))
        .returning(),
    );
    this.changes.publish({
      resource: 'todo',
      op: 'delete',
      row,
      actor: userId,
    });
  }

  async createSaving(userId: string, itemId: string, body: CreateSaving) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(bucketSavings)
        .values({ ...body, itemId, userId })
        .returning(),
      noWish(),
    );
    this.changes.publish({
      resource: 'saving',
      op: 'create',
      row,
      actor: userId,
    });
    return row;
  }

  async removeSaving(userId: string, id: string) {
    const row = firstOr404(
      await this.db
        .delete(bucketSavings)
        .where(and(eq(bucketSavings.id, id), eq(bucketSavings.userId, userId)))
        .returning(),
    );
    this.changes.publish({
      resource: 'saving',
      op: 'delete',
      row,
      actor: userId,
    });
  }
}

import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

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
    return { ...row, todos: [], savings: [] };
  }

  async updateItem(id: string, patch: UpdateItem) {
    const rows = await orIfMissingParent(
      this.db
        .update(bucketItems)
        .set(patch)
        .where(eq(bucketItems.id, id))
        .returning(),
      noMemory(),
    );
    return firstOr404(rows);
  }

  async removeItem(id: string) {
    firstOr404(
      await this.db
        .delete(bucketItems)
        .where(eq(bucketItems.id, id))
        .returning({ id: bucketItems.id }),
    );
  }

  async createTodo(userId: string, itemId: string, body: CreateTodo) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(bucketTodos)
        .values({ ...body, itemId, createdBy: userId })
        .returning(),
      noWish(),
    );
    return row;
  }

  async updateTodo(id: string, patch: UpdateTodo) {
    return firstOr404(
      await this.db
        .update(bucketTodos)
        .set(patch)
        .where(eq(bucketTodos.id, id))
        .returning(),
    );
  }

  async removeTodo(id: string) {
    firstOr404(
      await this.db
        .delete(bucketTodos)
        .where(eq(bucketTodos.id, id))
        .returning({ id: bucketTodos.id }),
    );
  }

  async createSaving(userId: string, itemId: string, body: CreateSaving) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(bucketSavings)
        .values({ ...body, itemId, userId })
        .returning(),
      noWish(),
    );
    return row;
  }

  async removeSaving(userId: string, id: string) {
    firstOr404(
      await this.db
        .delete(bucketSavings)
        .where(and(eq(bucketSavings.id, id), eq(bucketSavings.userId, userId)))
        .returning({ id: bucketSavings.id }),
    );
  }
}

import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { firstOr404, orIfMissingParent } from '../common/db.js';
import { memories } from '../db/schema.js';
import type { CreateMemory, UpdateMemory } from './memories.schemas.js';

const noChapter = () => new BadRequestException('This chapter does not exist');

@Injectable()
export class MemoriesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  list() {
    return this.db
      .select()
      .from(memories)
      .orderBy(desc(memories.date), desc(memories.createdAt));
  }

  async create(userId: string, body: CreateMemory) {
    const [row] = await orIfMissingParent(
      this.db
        .insert(memories)
        .values({ ...body, createdBy: userId })
        .returning(),
      noChapter(),
    );
    this.changes.publish({
      resource: 'memory',
      op: 'create',
      row,
      actor: userId,
    });
    return row;
  }

  async update(userId: string, id: string, patch: UpdateMemory) {
    const { old, row } = await this.db.transaction(async (tx) => {
      const old = firstOr404(
        await tx
          .select()
          .from(memories)
          .where(eq(memories.id, id))
          .for('update'),
      );
      const [row] = await orIfMissingParent(
        tx.update(memories).set(patch).where(eq(memories.id, id)).returning(),
        noChapter(),
      );
      return { old, row };
    });
    this.changes.publish({
      resource: 'memory',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }

  async remove(userId: string, id: string) {
    const row = firstOr404(
      await this.db.delete(memories).where(eq(memories.id, id)).returning(),
    );
    this.changes.publish({
      resource: 'memory',
      op: 'delete',
      row,
      actor: userId,
    });
  }
}

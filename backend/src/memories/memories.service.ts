import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404, orIfMissingParent } from '../common/db.js';
import { memories } from '../db/schema.js';
import type { CreateMemory, UpdateMemory } from './memories.schemas.js';

const noChapter = () => new BadRequestException('This chapter does not exist');

@Injectable()
export class MemoriesService {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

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
    return row;
  }

  async update(id: string, patch: UpdateMemory) {
    const rows = await orIfMissingParent(
      this.db
        .update(memories)
        .set(patch)
        .where(eq(memories.id, id))
        .returning(),
      noChapter(),
    );
    return firstOr404(rows);
  }

  async remove(id: string) {
    firstOr404(
      await this.db
        .delete(memories)
        .where(eq(memories.id, id))
        .returning({ id: memories.id }),
    );
  }
}

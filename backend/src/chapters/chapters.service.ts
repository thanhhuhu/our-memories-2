import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { firstOr404 } from '../common/db.js';
import { chapters } from '../db/schema.js';
import {
  type CreateChapter,
  DATES_MESSAGE,
  datesInOrder,
  type UpdateChapter,
} from './chapters.schemas.js';

@Injectable()
export class ChaptersService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  list() {
    return this.db.select().from(chapters).orderBy(asc(chapters.startDate));
  }

  async create(userId: string, body: CreateChapter) {
    const [row] = await this.db
      .insert(chapters)
      .values({ ...body, createdBy: userId })
      .returning();
    this.changes.publish({
      resource: 'chapter',
      op: 'create',
      row,
      actor: userId,
    });
    return row;
  }

  async update(userId: string, id: string, patch: UpdateChapter) {
    const { old, row } = await this.db.transaction(async (tx) => {
      // Lock the row: the new dates are checked against the ones already saved.
      const old = firstOr404(
        await tx
          .select()
          .from(chapters)
          .where(eq(chapters.id, id))
          .for('update'),
      );
      if (!datesInOrder({ ...old, ...patch }))
        throw new BadRequestException(DATES_MESSAGE);
      const [row] = await tx
        .update(chapters)
        .set(patch)
        .where(eq(chapters.id, id))
        .returning();
      return { old, row };
    });
    this.changes.publish({
      resource: 'chapter',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }

  /** Its memories go with it (cascade). */
  async remove(userId: string, id: string) {
    const row = firstOr404(
      await this.db.delete(chapters).where(eq(chapters.id, id)).returning(),
    );
    this.changes.publish({
      resource: 'chapter',
      op: 'delete',
      row,
      actor: userId,
    });
  }
}

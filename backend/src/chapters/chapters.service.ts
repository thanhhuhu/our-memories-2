import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  list() {
    return this.db.select().from(chapters).orderBy(asc(chapters.startDate));
  }

  async create(userId: string, body: CreateChapter) {
    const [row] = await this.db
      .insert(chapters)
      .values({ ...body, createdBy: userId })
      .returning();
    return row;
  }

  update(id: string, patch: UpdateChapter) {
    return this.db.transaction(async (tx) => {
      // Lock the row: the new dates are checked against the ones already saved.
      const current = firstOr404(
        await tx
          .select()
          .from(chapters)
          .where(eq(chapters.id, id))
          .for('update'),
      );
      if (!datesInOrder({ ...current, ...patch }))
        throw new BadRequestException(DATES_MESSAGE);
      const [row] = await tx
        .update(chapters)
        .set(patch)
        .where(eq(chapters.id, id))
        .returning();
      return row;
    });
  }

  /** Its memories go with it (cascade). */
  async remove(id: string) {
    firstOr404(
      await this.db
        .delete(chapters)
        .where(eq(chapters.id, id))
        .returning({ id: chapters.id }),
    );
  }
}

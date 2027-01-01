import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404 } from '../common/db.js';
import { journalEntries } from '../db/schema.js';

@Injectable()
export class EntriesService {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  list() {
    return this.db
      .select()
      .from(journalEntries)
      .orderBy(desc(journalEntries.date), desc(journalEntries.createdAt));
  }

  /** Writes your entry of that day; fields left out keep what was saved before. */
  async save(
    userId: string,
    date: string,
    content: { body?: string; photos?: string[] },
  ) {
    const [row] = await this.db
      .insert(journalEntries)
      .values({ ...content, userId, date })
      .onConflictDoUpdate({
        target: [journalEntries.userId, journalEntries.date],
        set: { ...content, updatedAt: new Date() },
      })
      .returning();
    return row;
  }

  async remove(userId: string, id: string) {
    firstOr404(
      await this.db
        .delete(journalEntries)
        .where(
          and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)),
        )
        .returning({ id: journalEntries.id }),
    );
  }
}

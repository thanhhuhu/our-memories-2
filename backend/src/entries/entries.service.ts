import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404, orIfTaken } from '../common/db.js';
import { journalEntries } from '../db/schema.js';

const TAKEN = 'You already wrote a diary entry for that day';
type Content = { body?: string; photos?: string[] };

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
  async save(userId: string, date: string, content: Content) {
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

  /** A new entry; never overwrites one written on another device. */
  async create(userId: string, content: Content & { date: string }) {
    const [row] = await orIfTaken(
      this.db
        .insert(journalEntries)
        .values({ ...content, userId })
        .returning(),
      TAKEN,
    );
    return row;
  }

  /** Edits your entry, and can move it to a free day. */
  async update(userId: string, id: string, patch: Content & { date?: string }) {
    const rows = await orIfTaken(
      this.db
        .update(journalEntries)
        .set({ ...patch, updatedAt: new Date() })
        .where(
          and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)),
        )
        .returning(),
      TAKEN,
    );
    return firstOr404(rows);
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

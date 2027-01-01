import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { firstOr404, orIfTaken } from '../common/db.js';
import { journalEntries } from '../db/schema.js';

const TAKEN = 'You already wrote a diary entry for that day';
type Content = { body?: string; photos?: string[] };

@Injectable()
export class EntriesService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  list() {
    return this.db
      .select()
      .from(journalEntries)
      .orderBy(desc(journalEntries.date), desc(journalEntries.createdAt));
  }

  /** Writes your entry of that day; fields left out keep what was saved before. */
  async save(userId: string, date: string, content: Content) {
    const { old, row } = await this.db.transaction(async (tx) => {
      const [old] = await tx
        .select()
        .from(journalEntries)
        .where(
          and(eq(journalEntries.userId, userId), eq(journalEntries.date, date)),
        )
        .for('update');
      const [row] = await tx
        .insert(journalEntries)
        .values({ ...content, userId, date })
        .onConflictDoUpdate({
          target: [journalEntries.userId, journalEntries.date],
          set: { ...content, updatedAt: new Date() },
        })
        .returning();
      return { old, row };
    });
    this.changes.publish({
      resource: 'entry',
      op: old ? 'update' : 'create',
      row,
      old,
      actor: userId,
    });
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
    this.changes.publish({
      resource: 'entry',
      op: 'create',
      row,
      actor: userId,
    });
    return row;
  }

  /** Edits your entry, and can move it to a free day. */
  async update(userId: string, id: string, patch: Content & { date?: string }) {
    const mine = and(
      eq(journalEntries.id, id),
      eq(journalEntries.userId, userId),
    );
    const { old, row } = await this.db.transaction(async (tx) => {
      const old = firstOr404(
        await tx.select().from(journalEntries).where(mine).for('update'),
      );
      const [row] = await orIfTaken(
        tx
          .update(journalEntries)
          .set({ ...patch, updatedAt: new Date() })
          .where(mine)
          .returning(),
        TAKEN,
      );
      return { old, row };
    });
    this.changes.publish({
      resource: 'entry',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }

  async remove(userId: string, id: string) {
    const row = firstOr404(
      await this.db
        .delete(journalEntries)
        .where(
          and(eq(journalEntries.id, id), eq(journalEntries.userId, userId)),
        )
        .returning(),
    );
    this.changes.publish({
      resource: 'entry',
      op: 'delete',
      row,
      actor: userId,
    });
  }
}

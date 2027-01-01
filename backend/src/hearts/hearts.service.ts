import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { orIfMissingParent } from '../common/db.js';
import { entryReactions, reactions } from '../db/schema.js';

export const HEART_KINDS = ['memory', 'entry'] as const;
export type HeartKind = (typeof HEART_KINDS)[number];

export type Heart = { kind: HeartKind; targetId: string; userId: string };

@Injectable()
export class HeartsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  async list() {
    const [onMemories, onEntries] = await Promise.all([
      this.db.select().from(reactions),
      this.db.select().from(entryReactions),
    ]);
    return [
      ...onMemories.map((r) => ({
        kind: 'memory' as const,
        targetId: r.memoryId,
        userId: r.userId,
      })),
      ...onEntries.map((r) => ({
        kind: 'entry' as const,
        targetId: r.entryId,
        userId: r.userId,
      })),
    ];
  }

  /** Sending a heart twice keeps one. */
  async add(userId: string, kind: HeartKind, targetId: string) {
    const added = await orIfMissingParent<unknown[]>(
      kind === 'memory'
        ? this.db
            .insert(reactions)
            .values({ memoryId: targetId, userId })
            .onConflictDoNothing()
            .returning()
        : this.db
            .insert(entryReactions)
            .values({ entryId: targetId, userId })
            .onConflictDoNothing()
            .returning(),
      new NotFoundException(`This ${kind} does not exist`),
    );
    if (added.length > 0) this.publish('create', { kind, targetId, userId });
  }

  /** Takes back your own heart; fine when there was none. */
  async remove(userId: string, kind: HeartKind, targetId: string) {
    const removed: unknown[] =
      kind === 'memory'
        ? await this.db
            .delete(reactions)
            .where(
              and(
                eq(reactions.memoryId, targetId),
                eq(reactions.userId, userId),
              ),
            )
            .returning()
        : await this.db
            .delete(entryReactions)
            .where(
              and(
                eq(entryReactions.entryId, targetId),
                eq(entryReactions.userId, userId),
              ),
            )
            .returning();
    if (removed.length > 0) this.publish('delete', { kind, targetId, userId });
  }

  private publish(op: 'create' | 'delete', row: Heart) {
    this.changes.publish({ resource: 'heart', op, row, actor: row.userId });
  }
}

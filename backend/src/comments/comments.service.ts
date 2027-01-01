import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { orIfMissingParent } from '../common/db.js';
import { bucketComments, comments, entryComments } from '../db/schema.js';

export const COMMENT_KINDS = ['memory', 'entry', 'wish'] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

type Row = { id: string; userId: string; body: string; createdAt: Date };
const toComment = (
  kind: CommentKind,
  targetId: string,
  { id, userId, body, createdAt }: Row,
) => ({
  id,
  kind,
  targetId,
  userId,
  body,
  createdAt,
});

export type Comment = ReturnType<typeof toComment>;

/** Three tables (memories, diary, wishes) seen as one list. */
@Injectable()
export class CommentsService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  /** Oldest first. */
  async list() {
    const [onMemories, onEntries, onWishes] = await Promise.all([
      this.db.select().from(comments),
      this.db.select().from(entryComments),
      this.db.select().from(bucketComments),
    ]);
    return [
      ...onMemories.map((r) => toComment('memory', r.memoryId, r)),
      ...onEntries.map((r) => toComment('entry', r.entryId, r)),
      ...onWishes.map((r) => toComment('wish', r.itemId, r)),
    ].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async create(
    userId: string,
    {
      kind,
      targetId,
      body,
    }: { kind: CommentKind; targetId: string; body: string },
  ) {
    const [row] = await orIfMissingParent<Row[]>(
      kind === 'memory'
        ? this.db
            .insert(comments)
            .values({ memoryId: targetId, userId, body })
            .returning()
        : kind === 'entry'
          ? this.db
              .insert(entryComments)
              .values({ entryId: targetId, userId, body })
              .returning()
          : this.db
              .insert(bucketComments)
              .values({ itemId: targetId, userId, body })
              .returning(),
      new NotFoundException(`This ${kind} does not exist`),
    );
    const comment = toComment(kind, targetId, row);
    this.changes.publish({
      resource: 'comment',
      op: 'create',
      row: comment,
      actor: userId,
    });
    return comment;
  }

  /** Ids are unique across the three tables, so look in each. */
  async remove(userId: string, id: string) {
    for (const [kind, table, target] of [
      ['memory', comments, comments.memoryId],
      ['entry', entryComments, entryComments.entryId],
      ['wish', bucketComments, bucketComments.itemId],
    ] as const) {
      const [gone] = await this.db
        .delete(table)
        .where(and(eq(table.id, id), eq(table.userId, userId)))
        .returning({
          id: table.id,
          targetId: target,
          userId: table.userId,
          body: table.body,
          createdAt: table.createdAt,
        });
      if (!gone) continue;
      this.changes.publish({
        resource: 'comment',
        op: 'delete',
        row: toComment(kind, gone.targetId, gone),
        actor: userId,
      });
      return;
    }
    throw new NotFoundException('Not found');
  }
}

import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404 } from '../common/db.js';
import { snaps } from '../db/schema.js';

const MAX_SNAPS = 300; // same as the app

@Injectable()
export class SnapsService {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** Newest first. */
  list() {
    return this.db
      .select()
      .from(snaps)
      .orderBy(desc(snaps.createdAt))
      .limit(MAX_SNAPS);
  }

  async create(userId: string, body: { photoPath: string; caption?: string }) {
    const [row] = await this.db
      .insert(snaps)
      .values({ ...body, userId })
      .returning();
    return row;
  }

  async remove(userId: string, id: string) {
    firstOr404(
      await this.db
        .delete(snaps)
        .where(and(eq(snaps.id, id), eq(snaps.userId, userId)))
        .returning({ id: snaps.id }),
    );
  }
}

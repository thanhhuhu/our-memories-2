import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ChangesService } from '../changes/changes.service.js';
import { firstOr404 } from '../common/db.js';
import { type User, users } from '../db/schema.js';

/** What the two of you see of each other: no email, no password hash. */
const member = {
  id: users.id,
  name: users.name,
  avatarPath: users.avatarPath,
  createdAt: users.createdAt,
};

export type Member = Pick<User, keyof typeof member>;

@Injectable()
export class MembersService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly changes: ChangesService,
  ) {}

  list() {
    return this.db.select(member).from(users).orderBy(asc(users.createdAt));
  }

  async update(
    userId: string,
    patch: { name: string | null } | { avatarPath: string | null },
  ) {
    const { old, row } = await this.db.transaction(async (tx) => {
      const old = firstOr404(
        await tx
          .select(member)
          .from(users)
          .where(eq(users.id, userId))
          .for('update'),
      );
      const [row] = await tx
        .update(users)
        .set(patch)
        .where(eq(users.id, userId))
        .returning(member);
      return { old, row };
    });
    this.changes.publish({
      resource: 'member',
      op: 'update',
      row,
      old,
      actor: userId,
    });
    return row;
  }
}

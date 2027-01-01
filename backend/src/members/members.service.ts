import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404 } from '../common/db.js';
import { users } from '../db/schema.js';

/** What the two of you see of each other: no email, no password hash. */
const member = {
  id: users.id,
  name: users.name,
  avatarPath: users.avatarPath,
  createdAt: users.createdAt,
};

@Injectable()
export class MembersService {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  list() {
    return this.db.select(member).from(users).orderBy(asc(users.createdAt));
  }

  async update(
    userId: string,
    patch: { name: string | null } | { avatarPath: string | null },
  ) {
    return firstOr404(
      await this.db
        .update(users)
        .set(patch)
        .where(eq(users.id, userId))
        .returning(member),
    );
  }
}

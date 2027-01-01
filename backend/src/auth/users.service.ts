import { Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { compare } from 'bcryptjs';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users, type User } from '../db/schema.js';
import type { AuthUser } from './auth.types.js';

function withoutHash(row: User): AuthUser {
  const { passwordHash: _passwordHash, ...user } = row;
  return user;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly hasher: PasswordHasher,
  ) {}

  async findById(id: string): Promise<AuthUser | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ? withoutHash(row) : null;
  }

  /** The user, or null when the email or the password is wrong. */
  async verify(email: string, password: string): Promise<AuthUser | null> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()));

    // bcrypt hashes come from Supabase or `npm run user:create`.
    const isBcrypt = row?.passwordHash.startsWith('$2') ?? false;
    // Without a row, verify() still checks a dummy hash, so timing doesn't reveal which emails exist.
    const valid =
      row && isBcrypt
        ? await compare(password, row.passwordHash)
        : await this.hasher.verify(password, row?.passwordHash);
    if (!row || !valid) return null;

    if (isBcrypt) {
      const passwordHash = await this.hasher.hash(password);
      await this.db
        .update(users)
        .set({ passwordHash })
        .where(eq(users.id, row.id));
    }
    return withoutHash(row);
  }

  /** False when the current password is wrong. */
  async changePassword(
    user: AuthUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> {
    if (!(await this.verify(user.email, currentPassword))) return false;
    const passwordHash = await this.hasher.hash(newPassword);
    await this.db
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, user.id));
    return true;
  }
}

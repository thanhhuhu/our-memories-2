import { Injectable } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { compare } from 'bcryptjs';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { users, type User } from '../db/schema.js';
import type { AuthUser } from './auth.types.js';

function publicUser(row: User): AuthUser {
  const {
    passwordHash: _passwordHash,
    tokenVersion: _tokenVersion,
    ...user
  } = row;
  return user;
}

@Injectable()
export class UsersService {
  private readonly revokedListeners = new Set<(userId: string) => void>();

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  /** The owner of a token, or null when the account is gone or the token is from before a new password. */
  async findByToken(id: string, version: unknown): Promise<AuthUser | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row && row.tokenVersion === (version ?? 0) ? publicUser(row) : null;
  }

  findByEmail(email: string): Promise<User | undefined> {
    return this.db
      .select()
      .from(users)
      .where(eq(users.email, email.trim().toLowerCase()))
      .then(([row]) => row);
  }

  /** What the app keeps after signing in. */
  async startSession(userId: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    const { accessToken } = await this.tokens.issue(userId, {
      method: 'password',
      claims: { ver: row.tokenVersion },
    });
    return { accessToken, user: publicUser(row) };
  }

  /** Called with the user's id when all tokens they had stop working. */
  onTokensRevoked(listener: (userId: string) => void) {
    this.revokedListeners.add(listener);
  }

  /** Every device has to sign in again with the new password. */
  async setPasswordHash(userId: string, passwordHash: string) {
    await this.db
      .update(users)
      .set({ passwordHash, tokenVersion: sql`${users.tokenVersion} + 1` })
      .where(eq(users.id, userId));
    for (const listener of this.revokedListeners) listener(userId);
  }

  /** The user, or null when the email or the password is wrong. */
  async verify(email: string, password: string): Promise<AuthUser | null> {
    const row = await this.findByEmail(email);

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
    return publicUser(row);
  }

  /** False when the current password is wrong. */
  async changePassword(
    user: AuthUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<boolean> {
    if (!(await this.verify(user.email, currentPassword))) return false;
    await this.setPasswordHash(user.id, await this.hasher.hash(newPassword));
    return true;
  }
}

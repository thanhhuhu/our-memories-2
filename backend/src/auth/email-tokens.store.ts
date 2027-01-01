import { Injectable } from '@nestjs/common';
import {
  AuthenticationStorage,
  type EmailTokenPurpose,
  type EmailTokenRecord,
  type EmailTokenStore,
} from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, inArray, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { emailTokens } from '../db/schema.js';

const MAX_TOKENS = 100; // two people never need more

/** Keeps "forgot password" links (hashed) in the database, so they survive a restart. */
@Injectable()
export class EmailTokensStore implements EmailTokenStore {
  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ emailTokens: this });
  }

  async saveEmailToken(record: EmailTokenRecord) {
    await this.db.insert(emailTokens).values(record);
    await this.db
      .delete(emailTokens)
      .where(lte(emailTokens.expiresAt, record.createdAt));
    const tooMany = this.db
      .select({ id: emailTokens.id })
      .from(emailTokens)
      .orderBy(desc(emailTokens.expiresAt))
      .offset(MAX_TOKENS);
    await this.db.delete(emailTokens).where(inArray(emailTokens.id, tooMany));
  }

  /** One DELETE … RETURNING, so a link works once. */
  async consumeEmailToken(
    id: string,
    purpose: EmailTokenPurpose,
  ): Promise<EmailTokenRecord | undefined> {
    const [row] = await this.db
      .delete(emailTokens)
      .where(and(eq(emailTokens.id, id), eq(emailTokens.purpose, purpose)))
      .returning();
    return (
      row && { ...row, purpose, fingerprint: row.fingerprint ?? undefined }
    );
  }

  async deleteUserEmailTokens(userId: string, purpose: EmailTokenPurpose) {
    await this.db
      .delete(emailTokens)
      .where(
        and(eq(emailTokens.userId, userId), eq(emailTokens.purpose, purpose)),
      );
  }
}

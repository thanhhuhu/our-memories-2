import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { type Change, ChangesService } from '../changes/changes.service.js';
import { bucketItems, journalEntries, memories, users } from '../db/schema.js';
import { describe, type TextOf } from './push-messages.js';
import { PushService } from './push.service.js';

/** Tells the other person about a change, in the background: saving never waits for it. */
@Injectable()
export class PushNotifier {
  private readonly logger = new Logger(PushNotifier.name);

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly push: PushService,
    changes: ChangesService,
  ) {
    changes.subscribe((change) => {
      this.notify(change).catch((error) => this.logger.error(error));
    });
  }

  private async notify(change: Change) {
    if (!this.push.enabled) return;
    const [author] = await this.db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, change.actor));
    const message = await describe(
      change,
      author?.name || 'Your love',
      this.textOf,
    );
    if (message) await this.push.send(message, { exceptUser: change.actor });
  }

  private readonly textOf: TextOf = async (kind, id) => {
    const [row] =
      kind === 'memory'
        ? await this.db
            .select({ text: memories.title })
            .from(memories)
            .where(eq(memories.id, id))
        : kind === 'entry'
          ? await this.db
              .select({ text: journalEntries.body })
              .from(journalEntries)
              .where(eq(journalEntries.id, id))
          : await this.db
              .select({ text: bucketItems.title })
              .from(bucketItems)
              .where(eq(bucketItems.id, id));
    return row?.text ?? '';
  };
}

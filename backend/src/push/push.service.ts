import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq, inArray, ne } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { type PushSubscription, pushSubscriptions } from '../db/schema.js';
import type { PushMessage } from './push-messages.js';
import { PushSender } from './push-sender.js';

type Who = { onlyUser: string } | { exceptUser: string } | 'everyone';

/** Sends a notification to saved phones and browsers, and forgets the ones that no longer exist. */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(
    @InjectDrizzle() private readonly db: NodePgDatabase,
    private readonly sender: PushSender,
  ) {}

  get enabled() {
    return this.sender.enabled;
  }

  /** How many devices got it. */
  async send(message: PushMessage, who: Who) {
    if (!this.enabled) return 0;
    const devices = await this.db
      .select()
      .from(pushSubscriptions)
      .where(
        who === 'everyone'
          ? undefined
          : 'onlyUser' in who
            ? eq(pushSubscriptions.userId, who.onlyUser)
            : ne(pushSubscriptions.userId, who.exceptUser),
      );
    const gone: string[] = [];
    const sent = await Promise.all(
      devices.map((device) => this.sendTo(device, message, gone)),
    );
    if (gone.length > 0)
      await this.db
        .delete(pushSubscriptions)
        .where(inArray(pushSubscriptions.endpoint, gone));
    return sent.filter(Boolean).length;
  }

  private async sendTo(
    device: PushSubscription,
    message: PushMessage,
    gone: string[],
  ) {
    try {
      await this.sender.send(device, JSON.stringify(message));
      return true;
    } catch (error) {
      const { statusCode } = error as { statusCode?: number };
      if (statusCode === 404 || statusCode === 410) gone.push(device.endpoint);
      else
        this.logger.warn(
          `A notification failed (${statusCode ?? String(error)})`,
        );
      return false;
    }
  }
}

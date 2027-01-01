import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { firstOr404 } from '../common/db.js';
import { pushSubscriptions } from '../db/schema.js';

type Subscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
};

/** Phones/browsers that want notifications. Nothing here is ever sent back to the app. */
@Injectable()
export class PushSubscriptionsService {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  async save(userId: string, { endpoint, ...rest }: Subscription) {
    const rows = await this.db
      .insert(pushSubscriptions)
      .values({ endpoint, ...rest, userId })
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: rest,
        setWhere: eq(pushSubscriptions.userId, userId),
      })
      .returning({ endpoint: pushSubscriptions.endpoint });
    if (rows.length === 0)
      throw new ConflictException('This device is registered to someone else');
  }

  async remove(userId: string, endpoint: string) {
    firstOr404(
      await this.db
        .delete(pushSubscriptions)
        .where(
          and(
            eq(pushSubscriptions.endpoint, endpoint),
            eq(pushSubscriptions.userId, userId),
          ),
        )
        .returning({ endpoint: pushSubscriptions.endpoint }),
    );
  }
}

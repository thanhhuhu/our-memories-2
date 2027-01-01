import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import type { PushSubscription } from '../db/schema.js';

/** The public key the app was built with has to belong to VAPID_PRIVATE_KEY. */
const vapidFrom = (config: ConfigService) => {
  const publicKey = config.get<string>('VAPID_PUBLIC_KEY')?.trim();
  const privateKey = config.get<string>('VAPID_PRIVATE_KEY')?.trim();
  if (!publicKey || !privateKey) return null;
  const subject =
    config.get<string>('VAPID_SUBJECT')?.trim() || 'mailto:noreply@example.com';
  return { subject, publicKey, privateKey };
};

/** The only place that talks to Google's / Apple's push servers. Off without VAPID keys. */
@Injectable()
export class PushSender {
  private readonly vapid: ReturnType<typeof vapidFrom>;

  constructor(config: ConfigService) {
    this.vapid = vapidFrom(config);
    if (!this.vapid)
      new Logger(PushSender.name).log(
        'Notifications are off: no VAPID keys in .env',
      );
  }

  get enabled() {
    return !!this.vapid;
  }

  async send({ endpoint, p256dh, auth }: PushSubscription, payload: string) {
    await webpush.sendNotification(
      { endpoint, keys: { p256dh, auth } },
      payload,
      { vapidDetails: this.vapid!, TTL: 24 * 60 * 60, timeout: 10_000 },
    );
  }
}

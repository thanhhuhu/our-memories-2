import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { occasions, TIME_ZONE } from './occasions.js';
import { PushService } from './push.service.js';

@Injectable()
export class DailyReminders {
  private readonly logger = new Logger(DailyReminders.name);

  constructor(
    private readonly config: ConfigService,
    private readonly push: PushService,
  ) {}

  /** Every morning at 8: anniversaries and milestone days, to both of you. */
  @Cron('0 8 * * *', { timeZone: TIME_ZONE })
  async remind(now = new Date()) {
    const start = this.config.get<string>('COUPLE_START_DATE');
    if (!start || !this.push.enabled) return;
    try {
      for (const message of occasions(start, now))
        await this.push.send(
          { ...message, url: '/home', tag: 'daily' },
          'everyone',
        );
    } catch (error) {
      this.logger.error(error);
    }
  }
}

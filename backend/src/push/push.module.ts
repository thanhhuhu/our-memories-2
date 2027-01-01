import { Module } from '@nestjs/common';
import { DailyReminders } from './daily-reminders.js';
import { PushController } from './push.controller.js';
import { PushNotifier } from './push-notifier.js';
import { PushSender } from './push-sender.js';
import { PushService } from './push.service.js';

@Module({
  controllers: [PushController],
  providers: [PushSender, PushService, PushNotifier, DailyReminders],
})
export class PushModule {}

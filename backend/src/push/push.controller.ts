import {
  Controller,
  HttpCode,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PushService } from './push.service.js';

@Controller('push')
export class PushController {
  constructor(private readonly push: PushService) {}

  /** POST /push/test — one notification to your own devices. */
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('test')
  @HttpCode(200)
  async test(@CurrentUser('id') userId: string) {
    if (!this.push.enabled)
      throw new ServiceUnavailableException(
        'Notifications are not set up on the server (VAPID keys)',
      );
    const sent = await this.push.send(
      {
        title: '💕 Notifications are on',
        body: "You'll hear from each other here.",
        url: '/us',
        tag: 'test',
      },
      { onlyUser: userId },
    );
    return { sent };
  }
}

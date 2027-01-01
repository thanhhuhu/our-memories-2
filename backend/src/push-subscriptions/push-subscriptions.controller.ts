import { Body, Controller, Delete, HttpCode, Put } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { PushSubscriptionsService } from './push-subscriptions.service.js';

const endpoint = z.url({ protocol: /^https$/ }).max(2000);
const removeSchema = z.object({ endpoint });
const saveSchema = z.object({
  endpoint,
  p256dh: z.string().min(1).max(200),
  auth: z.string().min(1).max(100),
  userAgent: z.string().max(500).nullable().optional(),
});

@Controller('push-subscriptions')
export class PushSubscriptionsController {
  constructor(private readonly subscriptions: PushSubscriptionsService) {}

  @Put()
  @HttpCode(204)
  save(
    @CurrentUser('id') userId: string,
    @Body({ schema: saveSchema }) body: z.infer<typeof saveSchema>,
  ) {
    return this.subscriptions.save(userId, body);
  }

  /** The endpoint is a long URL, so it comes in the body. */
  @Delete()
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Body({ schema: removeSchema }) body: z.infer<typeof removeSchema>,
  ) {
    return this.subscriptions.remove(userId, body.endpoint);
  }
}

import {
  Controller,
  Delete,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import {
  HEART_KINDS,
  type HeartKind,
  HeartsService,
} from './hearts.service.js';

const kindSchema = z.enum(HEART_KINDS);

@Controller('hearts/:kind/:targetId')
export class HeartsController {
  constructor(private readonly hearts: HeartsService) {}

  @Put()
  @HttpCode(204)
  add(
    @CurrentUser('id') userId: string,
    @Param('kind', { schema: kindSchema }) kind: HeartKind,
    @Param('targetId', ParseUUIDPipe) targetId: string,
  ) {
    return this.hearts.add(userId, kind, targetId);
  }

  @Delete()
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('kind', { schema: kindSchema }) kind: HeartKind,
    @Param('targetId', ParseUUIDPipe) targetId: string,
  ) {
    return this.hearts.remove(userId, kind, targetId);
  }
}

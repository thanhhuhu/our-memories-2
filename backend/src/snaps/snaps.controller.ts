import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { photoPath } from '../photos/photo-path.js';
import { SnapsService } from './snaps.service.js';

const snapSchema = z.object({
  photoPath,
  // Counted like PostgreSQL's char_length: an emoji is one character, not two.
  caption: z
    .string()
    .trim()
    .refine(
      (caption) => Array.from(caption).length <= 120,
      'At most 120 characters',
    )
    .optional(),
});

@Controller('snaps')
export class SnapsController {
  constructor(private readonly snaps: SnapsService) {}

  @Get()
  list() {
    return this.snaps.list();
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: snapSchema }) body: z.infer<typeof snapSchema>,
  ) {
    return this.snaps.create(userId, body);
  }

  /** Only your own. */
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.snaps.remove(userId, id);
  }
}

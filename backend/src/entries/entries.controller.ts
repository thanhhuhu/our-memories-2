import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { day, patchOf } from '../common/validation.js';
import { photoPaths } from '../photos/photo-path.js';
import { EntriesService } from './entries.service.js';

const entrySchema = patchOf(z.object({ body: z.string(), photos: photoPaths }));

/** The diary: one entry per person per day. Both can read, only the owner can write. */
@Controller('entries')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Get()
  list() {
    return this.entries.list();
  }

  @Put(':date')
  save(
    @CurrentUser('id') userId: string,
    @Param('date', { schema: day }) date: string,
    @Body({ schema: entrySchema }) body: z.infer<typeof entrySchema>,
  ) {
    return this.entries.save(userId, date, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.entries.remove(userId, id);
  }
}

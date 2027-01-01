import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { z } from 'zod';
import { day, patchOf } from '../common/validation.js';
import { photoPaths } from '../photos/photo-path.js';
import { EntriesService } from './entries.service.js';

const content = z.object({ body: z.string(), photos: photoPaths });
const entrySchema = patchOf(content);
const createSchema = content.partial().extend({ date: day });
const updateSchema = patchOf(content.extend({ date: day }));

/** The diary: one entry per person per day. Both can read, only the owner can write. */
@Controller('entries')
export class EntriesController {
  constructor(private readonly entries: EntriesService) {}

  @Get()
  list() {
    return this.entries.list();
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createSchema }) body: z.infer<typeof createSchema>,
  ) {
    return this.entries.create(userId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateSchema }) body: z.infer<typeof updateSchema>,
  ) {
    return this.entries.update(userId, id, body);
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

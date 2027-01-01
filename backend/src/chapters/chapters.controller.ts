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
} from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import {
  type CreateChapter,
  createChapterSchema,
  type UpdateChapter,
  updateChapterSchema,
} from './chapters.schemas.js';
import { ChaptersService } from './chapters.service.js';

@Controller('chapters')
export class ChaptersController {
  constructor(private readonly chapters: ChaptersService) {}

  @Get()
  list() {
    return this.chapters.list();
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createChapterSchema }) body: CreateChapter,
  ) {
    return this.chapters.create(userId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateChapterSchema }) body: UpdateChapter,
  ) {
    return this.chapters.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.chapters.remove(userId, id);
  }
}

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
import { COMMENT_KINDS, CommentsService } from './comments.service.js';

const commentSchema = z.object({
  kind: z.enum(COMMENT_KINDS),
  targetId: z.uuid(),
  body: z.string().trim().min(1).max(2000),
});

@Controller('comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Get()
  list() {
    return this.comments.list();
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: commentSchema }) body: z.infer<typeof commentSchema>,
  ) {
    return this.comments.create(userId, body);
  }

  /** Only your own. */
  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.comments.remove(userId, id);
  }
}

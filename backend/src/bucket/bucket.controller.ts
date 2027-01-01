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
  type CreateItem,
  createItemSchema,
  type CreateSaving,
  createSavingSchema,
  type CreateTodo,
  createTodoSchema,
  type UpdateItem,
  updateItemSchema,
  type UpdateTodo,
  updateTodoSchema,
} from './bucket.schemas.js';
import { BucketService } from './bucket.service.js';

@Controller()
export class BucketController {
  constructor(private readonly bucket: BucketService) {}

  @Get('bucket')
  list() {
    return this.bucket.list();
  }

  @Post('bucket')
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createItemSchema }) body: CreateItem,
  ) {
    return this.bucket.createItem(userId, body);
  }

  @Patch('bucket/:id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateItemSchema }) body: UpdateItem,
  ) {
    return this.bucket.updateItem(userId, id, body);
  }

  @Delete('bucket/:id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bucket.removeItem(userId, id);
  }

  @Post('bucket/:id/todos')
  addTodo(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) itemId: string,
    @Body({ schema: createTodoSchema }) body: CreateTodo,
  ) {
    return this.bucket.createTodo(userId, itemId, body);
  }

  @Patch('todos/:id')
  updateTodo(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateTodoSchema }) body: UpdateTodo,
  ) {
    return this.bucket.updateTodo(userId, id, body);
  }

  @Delete('todos/:id')
  @HttpCode(204)
  removeTodo(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bucket.removeTodo(userId, id);
  }

  @Post('bucket/:id/savings')
  addSaving(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) itemId: string,
    @Body({ schema: createSavingSchema }) body: CreateSaving,
  ) {
    return this.bucket.createSaving(userId, itemId, body);
  }

  /** Only your own. */
  @Delete('savings/:id')
  @HttpCode(204)
  removeSaving(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.bucket.removeSaving(userId, id);
  }
}

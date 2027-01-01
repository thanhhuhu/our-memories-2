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
  type CreateMemory,
  createMemorySchema,
  type UpdateMemory,
  updateMemorySchema,
} from './memories.schemas.js';
import { MemoriesService } from './memories.service.js';

@Controller('memories')
export class MemoriesController {
  constructor(private readonly memories: MemoriesService) {}

  @Get()
  list() {
    return this.memories.list();
  }

  @Post()
  create(
    @CurrentUser('id') userId: string,
    @Body({ schema: createMemorySchema }) body: CreateMemory,
  ) {
    return this.memories.create(userId, body);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body({ schema: updateMemorySchema }) body: UpdateMemory,
  ) {
    return this.memories.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.memories.remove(userId, id);
  }
}

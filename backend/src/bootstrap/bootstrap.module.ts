import { Module } from '@nestjs/common';
import { BucketModule } from '../bucket/bucket.module.js';
import { ChaptersModule } from '../chapters/chapters.module.js';
import { CommentsModule } from '../comments/comments.module.js';
import { EntriesModule } from '../entries/entries.module.js';
import { HeartsModule } from '../hearts/hearts.module.js';
import { MembersModule } from '../members/members.module.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { SnapsModule } from '../snaps/snaps.module.js';
import { BootstrapController } from './bootstrap.controller.js';

@Module({
  imports: [
    MembersModule,
    ChaptersModule,
    MemoriesModule,
    EntriesModule,
    CommentsModule,
    HeartsModule,
    BucketModule,
    SnapsModule,
  ],
  controllers: [BootstrapController],
})
export class BootstrapModule {}

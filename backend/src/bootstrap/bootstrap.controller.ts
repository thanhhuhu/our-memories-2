import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import type { AuthUser } from '../auth/auth.types.js';
import { BucketService } from '../bucket/bucket.service.js';
import { ChaptersService } from '../chapters/chapters.service.js';
import { CommentsService } from '../comments/comments.service.js';
import { EntriesService } from '../entries/entries.service.js';
import { HeartsService } from '../hearts/hearts.service.js';
import { MembersService } from '../members/members.service.js';
import { MemoriesService } from '../memories/memories.service.js';
import { SnapsService } from '../snaps/snaps.service.js';

/** GET /bootstrap — everything the app needs to open, in one request. */
@Controller('bootstrap')
export class BootstrapController {
  constructor(
    private readonly members: MembersService,
    private readonly chapters: ChaptersService,
    private readonly memories: MemoriesService,
    private readonly entries: EntriesService,
    private readonly comments: CommentsService,
    private readonly hearts: HeartsService,
    private readonly bucket: BucketService,
    private readonly snaps: SnapsService,
  ) {}

  @Get()
  async load(@CurrentUser() me: AuthUser) {
    const [
      members,
      chapters,
      memories,
      entries,
      comments,
      hearts,
      bucket,
      snaps,
    ] = await Promise.all([
      this.members.list(),
      this.chapters.list(),
      this.memories.list(),
      this.entries.list(),
      this.comments.list(),
      this.hearts.list(),
      this.bucket.list(),
      this.snaps.list(),
    ]);
    return {
      me,
      members,
      chapters,
      memories,
      entries,
      comments,
      hearts,
      bucket,
      snaps,
    };
  }
}

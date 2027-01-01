import { Injectable, Logger } from '@nestjs/common';
import type { Comment } from '../comments/comments.service.js';
import type {
  BucketItem,
  BucketSaving,
  BucketTodo,
  Chapter,
  JournalEntry,
  Memory,
  Snap,
} from '../db/schema.js';
import type { Heart } from '../hearts/hearts.service.js';
import type { Member } from '../members/members.service.js';

type Rows = {
  chapter: Chapter;
  memory: Memory;
  entry: JournalEntry;
  comment: Comment;
  heart: Heart;
  wish: BucketItem;
  todo: BucketTodo;
  saving: BucketSaving;
  snap: Snap;
  member: Member;
};

/** Something one of you just saved. Rows look the same as in the API's answers. */
export type Change = {
  [Resource in keyof Rows]: {
    resource: Resource;
    op: 'create' | 'update' | 'delete';
    /** The row now, or as it was when deleted. */
    row: Rows[Resource];
    /** The row before an update. */
    old?: Rows[Resource];
    /** Who did it. */
    actor: string;
  };
}[keyof Rows];

/**
 * Services call `publish()` once a change is saved; realtime and notifications listen.
 * Things removed along with something else (a chapter's memories) are not reported one by one.
 */
@Injectable()
export class ChangesService {
  private readonly logger = new Logger(ChangesService.name);
  private readonly listeners = new Set<(change: Change) => void>();

  subscribe(listener: (change: Change) => void) {
    this.listeners.add(listener);
  }

  /** Never throws: the change is already saved, so the request must succeed. */
  publish(change: Change) {
    for (const listener of this.listeners) {
      try {
        listener(change);
      } catch (error) {
        this.logger.error(error);
      }
    }
  }
}

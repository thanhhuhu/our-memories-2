import type { Tone } from '@/constants/theme';

import type { Chapter, Memory } from './seed';

export type { Chapter, Memory };
export type Mode = 'cloud' | 'local';
export type Status = 'loading' | 'signedOut' | 'ready';
export type Session = { user: { id: string; email?: string } };
export type Person = { id: string; name: string; initial: string; tone: Tone; avatar?: string };

/** Things that can have notes. Hearts work on memories and diary entries. */
export type Target = 'memory' | 'entry' | 'wish';
export type HeartTarget = Exclude<Target, 'wish'>;
export type Comment = { id: string; kind: Target; targetId: string; userId: string; body: string; createdAt: string };
export type Heart = { kind: HeartTarget; targetId: string; userId: string };

export type Entry = {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  body: string;
  photos: string[];
  createdAt: string;
  updatedAt: string;
};

export type BucketItem = {
  id: string;
  title: string;
  done: boolean;
  doneAt?: string;
  memoryId?: string;
  createdBy?: string;
  createdAt: string;
  place?: string;
  targetDate?: string;
  /** Money goal in VND. */
  budget?: number;
  link?: string;
  note?: string;
};
export type WishTodo = { id: string; itemId: string; title: string; price?: number; done: boolean; createdBy?: string };
export type Saving = { id: string; itemId: string; userId: string; amount: number; note?: string; createdAt: string };
export type BucketDetails = Partial<Pick<BucketItem, 'title' | 'place' | 'targetDate' | 'budget' | 'link' | 'note'>>;

/** A quick photo + caption sent straight to your partner (like Locket). */
export type Snap = { id: string; userId: string; photo: string; caption: string; createdAt: string };

export type ChapterInput = Omit<Chapter, 'id'>;
export type MemoryInput = Omit<Memory, 'id' | 'createdBy'>;
export type EntryInput = Pick<Entry, 'date' | 'body' | 'photos'>;

/** Everything the store holds. */
export type Data = {
  chapters: Chapter[];
  memories: Memory[];
  entries: Entry[];
  comments: Comment[];
  hearts: Heart[];
  bucket: BucketItem[];
  todos: WishTodo[];
  savings: Saving[];
  /** The two of you, keyed by user id, in the order you joined. */
  people: Record<string, Person>;
};

/**
 * Database schema — the same tables as `supabase/schema.sql` + migrations,
 * so data can be moved over later with almost no changes.
 *
 * Differences from Supabase:
 * - `users` replaces Supabase's `auth.users` + `members`: we store the
 *   password hash ourselves (step 2 in backend/README.md).
 * - There is no Row Level Security here: the API itself checks who may do what.
 *
 * After changing this file: `npm run db:generate` then `npm run db:migrate`.
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const photos = () =>
  text('photos')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`);

// ---------- People ----------
export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  name: text('name'),
  avatarPath: text('avatar_path'),
  /** Written into every token. Raising it signs out all devices (new password). */
  tokenVersion: integer('token_version').notNull().default(0),
  createdAt: createdAt(),
});

// "Forgot password" links. Only the SHA-256 of the token in the link is kept.
export const emailTokens = pgTable('email_tokens', {
  id: text('id').primaryKey(),
  purpose: text('purpose').notNull(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  /** Changes with the password, so a link stops working after any password change. */
  fingerprint: text('fingerprint'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});

// ---------- Story ----------
export const chapters = pgTable('chapters', {
  id: id(),
  title: text('title').notNull(),
  startDate: date('start_date').notNull(),
  endDate: date('end_date'),
  tone: text('tone').notNull().default('rose'),
  description: text('description').notNull().default(''),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const memories = pgTable(
  'memories',
  {
    id: id(),
    chapterId: uuid('chapter_id')
      .notNull()
      .references(() => chapters.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    date: date('date').notNull(),
    location: text('location').notNull().default(''),
    story: text('story').notNull().default(''),
    tone: text('tone').notNull().default('rose'),
    song: text('song'),
    songUrl: text('song_url'),
    photos: photos(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [index('memories_chapter_idx').on(t.chapterId), index('memories_date_idx').on(t.date)],
);

export const comments = pgTable('comments', {
  id: id(),
  memoryId: uuid('memory_id')
    .notNull()
    .references(() => memories.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

export const reactions = pgTable(
  'reactions',
  {
    memoryId: uuid('memory_id')
      .notNull()
      .references(() => memories.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.memoryId, t.userId] })],
);

// ---------- Diary ----------
export const journalEntries = pgTable(
  'journal_entries',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    date: date('date').notNull(),
    body: text('body').notNull().default(''),
    photos: photos(),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  // One entry per person per day.
  (t) => [unique('journal_entries_user_date').on(t.userId, t.date), index('journal_entries_date_idx').on(t.date)],
);

export const entryComments = pgTable('entry_comments', {
  id: id(),
  entryId: uuid('entry_id')
    .notNull()
    .references(() => journalEntries.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

export const entryReactions = pgTable(
  'entry_reactions',
  {
    entryId: uuid('entry_id')
      .notNull()
      .references(() => journalEntries.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.entryId, t.userId] })],
);

// ---------- Wishes (bucket list) ----------
export const bucketItems = pgTable('bucket_items', {
  id: id(),
  title: text('title').notNull(),
  done: boolean('done').notNull().default(false),
  doneAt: date('done_at'),
  memoryId: uuid('memory_id').references(() => memories.id, { onDelete: 'set null' }),
  place: text('place'),
  targetDate: date('target_date'),
  budget: bigint('budget', { mode: 'number' }), // VND
  link: text('link'),
  note: text('note'),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const bucketTodos = pgTable('bucket_todos', {
  id: id(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => bucketItems.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  price: bigint('price', { mode: 'number' }),
  done: boolean('done').notNull().default(false),
  createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
});

export const bucketSavings = pgTable('bucket_savings', {
  id: id(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => bucketItems.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  note: text('note'),
  createdAt: createdAt(),
});

export const bucketComments = pgTable('bucket_comments', {
  id: id(),
  itemId: uuid('item_id')
    .notNull()
    .references(() => bucketItems.id, { onDelete: 'cascade' }),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  createdAt: createdAt(),
});

// ---------- Snaps ----------
export const snaps = pgTable(
  'snaps',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    photoPath: text('photo_path').notNull(),
    caption: text('caption').notNull().default(''),
    createdAt: createdAt(),
  },
  (t) => [
    index('snaps_created_idx').on(t.createdAt.desc()),
    check('snaps_caption_check', sql`char_length(${t.caption}) <= 120`),
  ],
);

// One row per phone/browser that turned notifications on.
export const pushSubscriptions = pgTable('push_subscriptions', {
  endpoint: text('endpoint').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  p256dh: text('p256dh').notNull(),
  auth: text('auth').notNull(),
  userAgent: text('user_agent'),
  createdAt: createdAt(),
});

export type User = typeof users.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type Memory = typeof memories.$inferSelect;
export type JournalEntry = typeof journalEntries.$inferSelect;
export type BucketItem = typeof bucketItems.$inferSelect;
export type BucketTodo = typeof bucketTodos.$inferSelect;
export type BucketSaving = typeof bucketSavings.$inferSelect;
export type Snap = typeof snaps.$inferSelect;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;

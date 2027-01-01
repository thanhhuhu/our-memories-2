import type { SupabaseClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import type { Tone } from '@/constants/theme';

import type {
  BucketDetails,
  BucketItem,
  Chapter,
  ChapterInput,
  Comment,
  Entry,
  Heart,
  HeartTarget,
  Memory,
  MemoryInput,
  Saving,
  Snap,
  Target,
  WishTodo,
} from '../types';
import { toPeople } from './people';
import type { Remote } from './types';

const COMMENT_TABLES: Record<Target, { table: string; fk: string }> = {
  memory: { table: 'comments', fk: 'memory_id' },
  entry: { table: 'entry_comments', fk: 'entry_id' },
  wish: { table: 'bucket_comments', fk: 'item_id' },
};
const HEART_TABLES: Record<HeartTarget, { table: string; fk: string }> = {
  memory: { table: 'reactions', fk: 'memory_id' },
  entry: { table: 'entry_reactions', fk: 'entry_id' },
};
const MAX_SNAPS = 300;

// ---------- DB row mapping ----------
type Row = Record<string, unknown>;
/** A Supabase Realtime change for one row. */
type Change = { eventType: 'INSERT' | 'UPDATE' | 'DELETE'; new: Row; old: Row };
type ChapterRow = { id: string; title: string; start_date: string; end_date: string | null; tone: string; description: string };
type MemoryRow = {
  id: string;
  chapter_id: string;
  title: string;
  date: string;
  location: string;
  story: string;
  tone: string;
  song: string | null;
  song_url?: string | null;
  photos: string[] | null;
  created_by: string | null;
};
type MemberRow = { user_id: string; name?: string | null; avatar_path?: string | null };
type SnapRow = { id: string; user_id: string; photo_path: string; caption: string; created_at: string };

const s = (v: unknown) => (typeof v === 'string' && v ? v : undefined);
const n = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  title: r.title,
  startDate: r.start_date,
  endDate: r.end_date ?? undefined,
  tone: r.tone as Tone,
  description: r.description,
});
const chapterRow = (c: ChapterInput) => ({
  title: c.title,
  start_date: c.startDate,
  end_date: c.endDate ?? null,
  tone: c.tone,
  description: c.description,
});
const toMemory = (r: MemoryRow): Memory => ({
  id: r.id,
  chapterId: r.chapter_id,
  title: r.title,
  date: r.date,
  location: r.location,
  story: r.story,
  tone: r.tone as Tone,
  song: r.song ?? undefined,
  songUrl: r.song_url ?? undefined,
  photos: r.photos ?? [],
  createdBy: r.created_by ?? undefined,
});
const memoryRow = (m: MemoryInput, withSongUrl: boolean) => ({
  chapter_id: m.chapterId,
  title: m.title,
  date: m.date,
  location: m.location,
  story: m.story,
  tone: m.tone,
  song: m.song ?? null,
  ...(withSongUrl ? { song_url: m.songUrl ?? null } : null),
  photos: m.photos,
});
const toEntry = (r: Row): Entry => ({
  id: r.id as string,
  userId: r.user_id as string,
  date: r.date as string,
  body: (r.body as string) ?? '',
  photos: (r.photos as string[] | null) ?? [],
  createdAt: r.created_at as string,
  updatedAt: (r.updated_at as string) ?? (r.created_at as string),
});
const toBucket = (r: Row): BucketItem => ({
  id: r.id as string,
  title: r.title as string,
  done: !!r.done,
  doneAt: s(r.done_at),
  memoryId: s(r.memory_id),
  createdBy: s(r.created_by),
  createdAt: r.created_at as string,
  place: s(r.place),
  targetDate: s(r.target_date),
  budget: n(r.budget),
  link: s(r.link),
  note: s(r.note),
});
const bucketPatchRow = (p: BucketDetails) => {
  const out: Row = {};
  if ('title' in p) out.title = p.title;
  if ('place' in p) out.place = p.place || null;
  if ('targetDate' in p) out.target_date = p.targetDate || null;
  if ('budget' in p) out.budget = p.budget ?? null;
  if ('link' in p) out.link = p.link || null;
  if ('note' in p) out.note = p.note || null;
  return out;
};
const toTodo = (r: Row): WishTodo => ({
  id: r.id as string,
  itemId: r.item_id as string,
  title: r.title as string,
  price: n(r.price),
  done: !!r.done,
  createdBy: s(r.created_by),
});
const toSaving = (r: Row): Saving => ({
  id: r.id as string,
  itemId: r.item_id as string,
  userId: r.user_id as string,
  amount: Number(r.amount),
  note: s(r.note),
  createdAt: r.created_at as string,
});
const toComment = (kind: Target, r: Row): Comment => ({
  id: r.id as string,
  kind,
  targetId: r[COMMENT_TABLES[kind].fk] as string,
  userId: r.user_id as string,
  body: r.body as string,
  createdAt: r.created_at as string,
});
const toSnap = (r: SnapRow): Snap => ({ id: r.id, userId: r.user_id, photo: r.photo_path, caption: r.caption ?? '', createdAt: r.created_at });

/** Throws the error of a Supabase answer, otherwise returns its data. */
async function ok<T>(query: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await query;
  if (error) throw error;
  return data as T;
}

export function createSupabaseRemote(db: SupabaseClient): Remote {
  /** False until migration 003 has been run. */
  let hasSongUrl = true;

  return {
    info: { name: 'Supabase', resetsSignedOut: false, asksCurrentPassword: false, minPassword: 6, optimizesPhotos: true },
    cachePrefix: 'our-memories/cache/',
    staleMs: 30_000,

    // ---------- auth ----------
    watchSession(onSession, onRecovery) {
      db.auth.getSession().then(({ data }) => onSession(data.session));
      const { data: sub } = db.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') onRecovery();
        onSession(session);
      });
      return () => sub.subscription.unsubscribe();
    },
    async signIn(email, password) {
      const { error } = await db.auth.signInWithPassword({ email, password });
      return error ? error.message : null;
    },
    async signOut() {
      await db.auth.signOut();
    },
    async sendPasswordReset(email) {
      const redirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo });
      return error ? error.message : null;
    },
    async changePassword(password) {
      const { error } = await db.auth.updateUser({ password });
      return error ? error.message : null;
    },

    // ---------- loading ----------
    async load(user, apply) {
      const [c, m] = await Promise.all([
        db.from('chapters').select('*').order('start_date'),
        db.from('memories').select('*').order('date', { ascending: false }),
      ]);
      if (c.error || m.error) return (c.error ?? m.error)!.message;
      const memRows = m.data as MemoryRow[];
      apply({ chapters: (c.data as ChapterRow[]).map(toChapter), memories: memRows.map(toMemory) });

      // Everything below needs the migrations; degrade gracefully if they haven't been run.
      const miss = new Set<string>();
      hasSongUrl = !(memRows.length && !('song_url' in memRows[0]));
      if (!hasSongUrl) miss.add('003_together.sql');

      let members = await db.from('members').select('user_id, name, avatar_path').order('created_at');
      if (members.error) {
        miss.add('003_together.sql');
        members = (await db.from('members').select('user_id, name').order('created_at')) as typeof members;
      }
      if (members.error) {
        miss.add('002_member_names.sql');
        members = (await db.from('members').select('user_id').order('created_at')) as typeof members;
      }
      if (!members.error && members.data) {
        const list = (members.data as MemberRow[]).map((r) => ({ id: r.user_id, name: r.name, avatar: r.avatar_path }));
        apply({ people: toPeople(list, user) });
      }

      const q = (table: string, order = 'created_at', ascending = true) =>
        db.from(table).select('*').order(order, { ascending });
      const [cm, rx, bk, en, ec, er, td, sv, bc] = await Promise.all([
        q('comments'),
        db.from('reactions').select('memory_id, user_id'),
        q('bucket_items', 'created_at', false),
        q('journal_entries', 'date', false),
        q('entry_comments'),
        db.from('entry_reactions').select('entry_id, user_id'),
        q('bucket_todos'),
        q('bucket_savings'),
        q('bucket_comments'),
      ]);
      if (cm.error || rx.error || bk.error) miss.add('003_together.sql');
      if (en.error || ec.error || er.error || td.error || sv.error || bc.error) miss.add('004_diary_wish_details.sql');

      const rows = (r: { data: unknown; error: unknown }) => (r.error ? [] : ((r.data ?? []) as Row[]));
      apply({
        comments: [
          ...rows(cm).map((r) => toComment('memory', r)),
          ...rows(ec).map((r) => toComment('entry', r)),
          ...rows(bc).map((r) => toComment('wish', r)),
        ],
        hearts: [
          ...rows(rx).map((r) => ({ kind: 'memory' as const, targetId: r.memory_id as string, userId: r.user_id as string })),
          ...rows(er).map((r) => ({ kind: 'entry' as const, targetId: r.entry_id as string, userId: r.user_id as string })),
        ],
        bucket: rows(bk).map(toBucket),
        entries: rows(en).map(toEntry),
        todos: rows(td).map(toTodo),
        savings: rows(sv).map(toSaving),
        missing: [...miss],
      });
      return null;
    },

    /** Applies each change your partner makes to just that row. */
    watch(live) {
      const channel = db.channel('db-changes');
      const on = (table: string, handler: (c: Change) => void) =>
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, (payload) => handler(payload as unknown as Change));
      const isDelete = (c: Change) => c.eventType === 'DELETE';
      const oldId = (c: Change) => c.old.id as string;

      on('chapters', (c) => (isDelete(c) ? live.removed('chapter', oldId(c)) : live.saved('chapter', toChapter(c.new as unknown as ChapterRow))));
      on('memories', (c) => (isDelete(c) ? live.removed('memory', oldId(c)) : live.saved('memory', toMemory(c.new as unknown as MemoryRow))));
      on('journal_entries', (c) => (isDelete(c) ? live.removed('entry', oldId(c)) : live.saved('entry', toEntry(c.new))));
      (Object.keys(COMMENT_TABLES) as Target[]).forEach((kind) =>
        on(COMMENT_TABLES[kind].table, (c) =>
          isDelete(c) ? live.removed('comment', oldId(c)) : live.saved('comment', toComment(kind, c.new)),
        ),
      );
      (Object.keys(HEART_TABLES) as HeartTarget[]).forEach((kind) =>
        on(HEART_TABLES[kind].table, (c) => {
          const row = isDelete(c) ? c.old : c.new;
          const h: Heart = { kind, targetId: row[HEART_TABLES[kind].fk] as string, userId: row.user_id as string };
          live.heart(h, !isDelete(c));
        }),
      );
      on('bucket_items', (c) => (isDelete(c) ? live.removed('wish', oldId(c)) : live.saved('wish', toBucket(c.new))));
      on('bucket_todos', (c) => (isDelete(c) ? live.removed('todo', oldId(c)) : live.saved('todo', toTodo(c.new))));
      on('bucket_savings', (c) => (isDelete(c) ? live.removed('saving', oldId(c)) : live.saved('saving', toSaving(c.new))));
      on('members', live.reloadSoon); // names / avatars: rare, just reload

      let subscribedOnce = false;
      channel.subscribe((state) => {
        if (state === 'SUBSCRIBED') {
          // After a dropped connection we may have missed changes: catch up once.
          if (subscribedOnce) live.reloadSoon();
          subscribedOnce = true;
        }
      });
      return () => {
        db.removeChannel(channel);
      };
    },

    // ---------- changes ----------
    addChapter: async (c) => toChapter(await ok(db.from('chapters').insert(chapterRow(c)).select().single())),
    updateChapter: async (id, c) => toChapter(await ok(db.from('chapters').update(chapterRow(c)).eq('id', id).select().single())),
    deleteChapter: (id) => ok(db.from('chapters').delete().eq('id', id)),

    addMemory: async (m) => toMemory(await ok(db.from('memories').insert(memoryRow(m, hasSongUrl)).select().single())),
    updateMemory: async (id, m) =>
      toMemory(await ok(db.from('memories').update(memoryRow(m, hasSongUrl)).eq('id', id).select().single())),
    deleteMemory: (id) => ok(db.from('memories').delete().eq('id', id)),

    addEntry: async (e) => toEntry(await saveEntry(db.from('journal_entries').insert({ ...e, updated_at: now() }).select().single())),
    updateEntry: async (id, e) =>
      toEntry(await saveEntry(db.from('journal_entries').update({ ...e, updated_at: now() }).eq('id', id).select().single())),
    deleteEntry: (id) => ok(db.from('journal_entries').delete().eq('id', id)),

    async addComment(kind, targetId, body) {
      const { table, fk } = COMMENT_TABLES[kind];
      return toComment(kind, await ok(db.from(table).insert({ [fk]: targetId, body } as never).select().single()));
    },
    deleteComment: (kind, id) => ok(db.from(COMMENT_TABLES[kind].table).delete().eq('id', id)),
    async setHeart({ kind, targetId, userId }, on) {
      const { table, fk } = HEART_TABLES[kind];
      await ok(
        on
          ? db.from(table).insert({ [fk]: targetId } as never)
          : db.from(table).delete().eq(fk, targetId).eq('user_id', userId),
      );
    },

    addWish: async (title) => toBucket(await ok(db.from('bucket_items').insert({ title }).select().single())),
    updateWish: (id, patch) => ok(db.from('bucket_items').update(bucketPatchRow(patch)).eq('id', id)),
    setWishDone: (id, doneAt, memoryId) =>
      ok(
        db
          .from('bucket_items')
          .update({ done: !!doneAt, done_at: doneAt, ...(memoryId !== undefined ? { memory_id: memoryId } : null) })
          .eq('id', id),
      ),
    deleteWish: (id) => ok(db.from('bucket_items').delete().eq('id', id)),
    addTodo: async (itemId, title, price) =>
      toTodo(await ok(db.from('bucket_todos').insert({ item_id: itemId, title, price: price ?? null }).select().single())),
    setTodoDone: (id, done) => ok(db.from('bucket_todos').update({ done }).eq('id', id)),
    deleteTodo: (id) => ok(db.from('bucket_todos').delete().eq('id', id)),
    addSaving: async (itemId, amount, note) =>
      toSaving(await ok(db.from('bucket_savings').insert({ item_id: itemId, amount, note: note ?? null }).select().single())),
    deleteSaving: (id) => ok(db.from('bucket_savings').delete().eq('id', id)),

    setMyName: (userId, name) => ok(db.from('members').update({ name }).eq('user_id', userId)),
    setMyAvatar: (userId, path) => ok(db.from('members').update({ avatar_path: path }).eq('user_id', userId)),

    // ---------- snaps ----------
    async loadSnaps() {
      const { data, error } = await db.from('snaps').select('*').order('created_at', { ascending: false }).limit(MAX_SNAPS);
      return error ? null : (data as SnapRow[]).map(toSnap); // an error means migration 005 hasn't been run
    },
    watchSnaps(onSaved, onRemoved) {
      const channel = db
        .channel('snaps')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'snaps' }, (payload) => {
          if (payload.eventType === 'DELETE') onRemoved((payload.old as { id: string }).id);
          else onSaved(toSnap(payload.new as SnapRow));
        })
        .subscribe();
      return () => {
        db.removeChannel(channel);
      };
    },
    addSnap: async (photo, caption) => toSnap(await ok(db.from('snaps').insert({ photo_path: photo, caption }).select().single())),
    deleteSnap: (id) => ok(db.from('snaps').delete().eq('id', id)),
  };
}

const now = () => new Date().toISOString();

async function saveEntry(query: PromiseLike<{ data: unknown; error: { code?: string } | null }>): Promise<Row> {
  const { data, error } = await query;
  if (error?.code === '23505') throw new Error('You already wrote a diary entry for that day — open it to edit.');
  if (error) throw error;
  return data as Row;
}

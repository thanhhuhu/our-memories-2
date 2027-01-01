import type { Tone } from '@/constants/theme';
import { api, apiChangePassword, apiResetPassword, apiSignIn, apiSignOut, type ApiUser, watchApiSession } from '@/lib/api';
import { API_URL } from '@/lib/backend';
import { isLive, type LiveEvent, listenLive } from '@/lib/live';
import { forgetResetToken, resetToken } from '@/lib/reset-link';

import type { BucketDetails, BucketItem, Chapter, ChapterInput, Comment, Entry, Heart, Memory, MemoryInput, Saving, Snap, WishTodo } from '../types';
import { toPeople } from './people';
import type { LiveHandlers, Remote } from './types';

// ---------- rows → app types (null becomes undefined) ----------
type Nullable<T> = { [K in keyof T]: undefined extends T[K] ? Exclude<T[K], undefined> | null : T[K] };
type ChapterRow = Nullable<Required<Chapter>> & { endDate: string | null; tone: string };
type MemoryRow = Omit<Required<Memory>, 'song' | 'songUrl' | 'createdBy'> & { song: string | null; songUrl: string | null; createdBy: string | null };
type WishRow = { [K in keyof Required<BucketItem>]: Required<BucketItem>[K] | null } & Pick<BucketItem, 'id' | 'title' | 'done' | 'createdAt'>;
type TodoRow = Omit<WishTodo, 'price' | 'createdBy'> & { price: number | null; createdBy: string | null };
type SavingRow = Omit<Saving, 'note'> & { note: string | null };
type MemberRow = { id: string; name: string | null; avatarPath: string | null };
type SnapRow = Omit<Snap, 'photo'> & { photoPath: string };
type Bootstrap = {
  me: ApiUser;
  members: MemberRow[];
  chapters: ChapterRow[];
  memories: MemoryRow[];
  entries: Entry[];
  comments: Comment[];
  hearts: Heart[];
  bucket: (WishRow & { todos: TodoRow[]; savings: SavingRow[] })[];
};

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  title: r.title,
  startDate: r.startDate,
  endDate: r.endDate ?? undefined,
  tone: r.tone as Tone,
  description: r.description,
});
const toMemory = (r: MemoryRow): Memory => ({
  id: r.id,
  chapterId: r.chapterId,
  title: r.title,
  date: r.date,
  location: r.location,
  story: r.story,
  tone: r.tone as Tone,
  song: r.song ?? undefined,
  songUrl: r.songUrl ?? undefined,
  photos: r.photos,
  createdBy: r.createdBy ?? undefined,
});
const toEntry = (r: Entry): Entry => ({
  id: r.id,
  userId: r.userId,
  date: r.date,
  body: r.body,
  photos: r.photos,
  createdAt: r.createdAt,
  updatedAt: r.updatedAt,
});
const toWish = (r: WishRow): BucketItem => ({
  id: r.id,
  title: r.title,
  done: r.done,
  doneAt: r.doneAt ?? undefined,
  memoryId: r.memoryId ?? undefined,
  createdBy: r.createdBy ?? undefined,
  createdAt: r.createdAt,
  place: r.place || undefined,
  targetDate: r.targetDate ?? undefined,
  budget: r.budget ?? undefined,
  link: r.link || undefined,
  note: r.note || undefined,
});
const toTodo = (r: TodoRow): WishTodo => ({
  id: r.id,
  itemId: r.itemId,
  title: r.title,
  price: r.price ?? undefined,
  done: r.done,
  createdBy: r.createdBy ?? undefined,
});
const toSaving = (r: SavingRow): Saving => ({
  id: r.id,
  itemId: r.itemId,
  userId: r.userId,
  amount: r.amount,
  note: r.note || undefined,
  createdAt: r.createdAt,
});
const toSnap = (r: SnapRow): Snap => ({ id: r.id, userId: r.userId, photo: r.photoPath, caption: r.caption, createdAt: r.createdAt });

// JSON drops `undefined`, so a cleared field has to be sent as null.
const chapterBody = (c: ChapterInput) => ({ ...c, endDate: c.endDate ?? null });
const memoryBody = (m: MemoryInput) => ({ ...m, song: m.song ?? null, songUrl: m.songUrl ?? null });
const wishBody = (p: BucketDetails) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v === undefined || v === '' ? null : v]));

const messageFrom = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** For the sign-in screens: the message, or null when it worked. */
const attempt = (work: Promise<unknown>) => work.then(() => null, messageFrom);

/** Applies one change from the live connection. */
function applyEvent({ resource, op, row }: LiveEvent, live: LiveHandlers) {
  const removed = op === 'delete';
  const { id } = row as { id: string };
  switch (resource) {
    case 'heart':
      return live.heart(row as Heart, !removed);
    case 'member':
      return live.reloadSoon();
    case 'chapter':
    case 'memory':
      if (removed) {
        live.removed(resource, id);
        return live.reloadSoon(); // wishes may have lost their memory, a chapter its memories
      }
      return resource === 'chapter' ? live.saved('chapter', toChapter(row as ChapterRow)) : live.saved('memory', toMemory(row as MemoryRow));
    case 'entry':
      return removed ? live.removed('entry', id) : live.saved('entry', toEntry(row as Entry));
    case 'comment':
      return removed ? live.removed('comment', id) : live.saved('comment', row as Comment);
    case 'wish':
      return removed ? live.removed('wish', id) : live.saved('wish', toWish(row as WishRow));
    case 'todo':
      return removed ? live.removed('todo', id) : live.saved('todo', toTodo(row as TodoRow));
    case 'saving':
      return removed ? live.removed('saving', id) : live.saved('saving', toSaving(row as SavingRow));
  }
}

/** Our own backend (backend/). */
export const apiRemote: Remote = {
  info: { name: 'your own server', resetsSignedOut: true, asksCurrentPassword: true, minPassword: 8, optimizesPhotos: false },
  // Accounts moved from Supabase keep their ids, so the server is part of the name.
  cachePrefix: `our-memories/api-cache/${API_URL}/`,
  pollMs: 30_000,
  isLive,
  staleMs: 5_000,

  watchSession: (onSession, onRecovery) => {
    if (resetToken()) onRecovery();
    return watchApiSession((s) => onSession(s && { user: { id: s.user.id, email: s.user.email } }));
  },
  signIn: (email, password) => attempt(apiSignIn(email, password)),
  signOut: async () => {
    forgetResetToken();
    apiSignOut();
  },
  sendPasswordReset: (email) => attempt(api('POST', '/auth/forgot-password', { body: { email }, anonymous: true })),
  changePassword: (newPassword, currentPassword) => {
    const token = resetToken();
    return attempt(token ? apiResetPassword(token, newPassword).then(forgetResetToken) : apiChangePassword(currentPassword, newPassword));
  },

  async load(_user, apply) {
    let all: Bootstrap;
    try {
      all = await api<Bootstrap>('GET', '/bootstrap');
    } catch (e) {
      return messageFrom(e);
    }
    apply({
      people: toPeople(all.members.map((m) => ({ id: m.id, name: m.name, avatar: m.avatarPath })), all.me),
      chapters: all.chapters.map(toChapter),
      memories: all.memories.map(toMemory),
      entries: all.entries.map(toEntry),
      comments: all.comments,
      hearts: all.hearts,
      bucket: all.bucket.map(toWish),
      todos: all.bucket.flatMap((w) => w.todos).map(toTodo),
      savings: all.bucket.flatMap((w) => w.savings).map(toSaving),
      missing: [],
    });
    return null;
  },
  watch: (live) => listenLive({ onChange: (event) => applyEvent(event, live), onConnect: live.reloadSoon }),

  addChapter: async (c) => toChapter(await api('POST', '/chapters', { body: chapterBody(c) })),
  updateChapter: async (id, c) => toChapter(await api('PATCH', `/chapters/${id}`, { body: chapterBody(c) })),
  deleteChapter: (id) => api('DELETE', `/chapters/${id}`),
  addMemory: async (m) => toMemory(await api('POST', '/memories', { body: memoryBody(m) })),
  updateMemory: async (id, m) => toMemory(await api('PATCH', `/memories/${id}`, { body: memoryBody(m) })),
  deleteMemory: (id) => api('DELETE', `/memories/${id}`),
  addEntry: async (e) => toEntry(await api('POST', '/entries', { body: e })),
  updateEntry: async (id, e) => toEntry(await api('PATCH', `/entries/${id}`, { body: e })),
  deleteEntry: (id) => api('DELETE', `/entries/${id}`),

  addComment: (kind, targetId, body) => api<Comment>('POST', '/comments', { body: { kind, targetId, body } }),
  deleteComment: (_kind, id) => api('DELETE', `/comments/${id}`),
  setHeart: ({ kind, targetId }, on) => api(on ? 'PUT' : 'DELETE', `/hearts/${kind}/${targetId}`),

  addWish: async (title) => toWish(await api('POST', '/bucket', { body: { title } })),
  updateWish: async (id, patch) => {
    await api<unknown>('PATCH', `/bucket/${id}`, { body: wishBody(patch) });
  },
  setWishDone: async (id, doneAt, memoryId) => {
    await api<unknown>('PATCH', `/bucket/${id}`, { body: { done: !!doneAt, doneAt, memoryId } });
  },
  deleteWish: (id) => api('DELETE', `/bucket/${id}`),
  addTodo: async (itemId, title, price) => toTodo(await api('POST', `/bucket/${itemId}/todos`, { body: { title, price } })),
  setTodoDone: async (id, done) => {
    await api<unknown>('PATCH', `/todos/${id}`, { body: { done } });
  },
  deleteTodo: (id) => api('DELETE', `/todos/${id}`),
  addSaving: async (itemId, amount, note) => toSaving(await api('POST', `/bucket/${itemId}/savings`, { body: { amount, note } })),
  deleteSaving: (id) => api('DELETE', `/savings/${id}`),

  setMyName: async (_userId, name) => {
    await api<unknown>('PATCH', '/members/me', { body: { name } });
  },
  setMyAvatar: async (_userId, path) => {
    await api<unknown>('PUT', '/members/me/avatar', { body: { path } });
  },

  loadSnaps: async () => (await api<SnapRow[]>('GET', '/snaps')).map(toSnap),
  watchSnaps: (onSaved, onRemoved, onMissed) =>
    listenLive({
      onChange: ({ resource, op, row }) => {
        if (resource !== 'snap') return;
        if (op === 'delete') onRemoved((row as { id: string }).id);
        else onSaved(toSnap(row as SnapRow));
      },
      onConnect: onMissed,
    }),
  addSnap: async (photoPath, caption) => toSnap(await api('POST', '/snaps', { body: { photoPath, caption } })),
  deleteSnap: (id) => api('DELETE', `/snaps/${id}`),
};

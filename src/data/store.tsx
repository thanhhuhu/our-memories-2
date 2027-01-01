import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { couple } from '@/config';
import { clearPhotoUrlCache } from '@/lib/photo-urls';
import { deletePhotos, uploadPhoto } from '@/lib/photos';
import { onReturn, pollWhileVisible } from '@/lib/visibility';
import { toISO, today } from '@/utils/date';

import { remote, type BackendInfo } from './remote';
import type { LiveItems, Loaded } from './remote/types';
import { seedChapters, seedMemories } from './seed';
import type {
  BucketDetails,
  BucketItem,
  Chapter,
  ChapterInput,
  Comment,
  Data,
  Entry,
  Heart,
  HeartTarget,
  Memory,
  MemoryInput,
  Mode,
  Person,
  Saving,
  Session,
  Status,
  Target,
  WishTodo,
} from './types';

export type * from './types';

type Store = {
  mode: Mode;
  /** The server in use; null in demo mode. */
  backend: BackendInfo | null;
  status: Status;
  session: Session | null;
  /** Current user id ("local" in demo mode). */
  me: string;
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
  error: string | null;
  /** Names of migrations that seem not to have been run yet. */
  missing: string[];
  addChapter: (c: ChapterInput) => Promise<Chapter>;
  updateChapter: (id: string, c: ChapterInput) => Promise<void>;
  deleteChapter: (id: string) => Promise<void>;
  addMemory: (m: MemoryInput) => Promise<Memory>;
  /** `removedPhotos` are deleted from storage after the update succeeds. */
  updateMemory: (id: string, m: MemoryInput, removedPhotos?: string[]) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  /** Creates or updates *my* entry for that date. */
  saveEntry: (e: { id?: string; date: string; body: string; photos: string[] }, removedPhotos?: string[]) => Promise<Entry>;
  deleteEntry: (id: string) => Promise<void>;
  addComment: (kind: Target, targetId: string, body: string) => Promise<void>;
  deleteComment: (id: string) => Promise<void>;
  toggleHeart: (kind: HeartTarget, targetId: string) => Promise<void>;
  addBucketItem: (title: string) => Promise<void>;
  updateBucketItem: (id: string, patch: BucketDetails) => Promise<void>;
  setBucketDone: (id: string, done: boolean, memoryId?: string) => Promise<void>;
  deleteBucketItem: (id: string) => Promise<void>;
  addTodo: (itemId: string, title: string, price?: number) => Promise<void>;
  toggleTodo: (id: string) => Promise<void>;
  deleteTodo: (id: string) => Promise<void>;
  addSaving: (itemId: string, amount: number, note?: string) => Promise<void>;
  deleteSaving: (id: string) => Promise<void>;
  setMyName: (name: string) => Promise<void>;
  setMyAvatar: (uri: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Email a password-reset link. Returns an error message or null. */
  sendPasswordReset: (email: string) => Promise<string | null>;
  /** Set a new password for the signed-in user (some servers want the current one). Returns an error message or null. */
  changePassword: (password: string, current?: string) => Promise<string | null>;
  /** The user opened a password-reset link and must choose a new password. */
  recovering: boolean;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const LOCAL_KEY = 'our-memories/v1';
const LOCAL_ME = 'local';
const SNAPSHOT_VERSION = 1;
type Snapshot = Data & { v: number };

/** Replace the item matching `same` (or add it), optionally keeping the list sorted. */
function upsertBy<T>(list: T[], item: T, same: (x: T) => boolean, sort?: (a: T, b: T) => number): T[] {
  const i = list.findIndex(same);
  const next = i < 0 ? [...list, item] : list.map((x, j) => (j === i ? item : x));
  return sort ? next.sort(sort) : next;
}
const localId = (p: string) => `${p}${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

const LOCAL_PEOPLE: Record<string, Person> = {
  [LOCAL_ME]: { id: LOCAL_ME, name: 'You', initial: couple.initials[0], tone: 'sky' },
};

type LocalState = Partial<Data>;

/**
 * One store for every screen:
 * - cloud: a server shared between both of you (Supabase or our own backend, see ./remote)
 * - local: AsyncStorage/localStorage on this device only — demo mode
 */
export function MemoriesProvider({ children }: { children: ReactNode }) {
  const mode: Mode = remote ? 'cloud' : 'local';
  const [status, setStatus] = useState<Status>('loading');
  const [recovering, setRecovering] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [bucket, setBucket] = useState<BucketItem[]>([]);
  const [todos, setTodos] = useState<WishTodo[]>([]);
  const [savings, setSavings] = useState<Saving[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>(remote ? {} : LOCAL_PEOPLE);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const localLoaded = useRef(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  /** Fresh data has arrived from the server for this user (so the cached copy must not overwrite it). */
  const serverLoaded = useRef(false);
  const lastRefresh = useRef(0);
  /** Our own changes being saved right now / saved so far: a reload that overlaps one is out of date. */
  const saving = useRef(0);
  const saved = useRef(0);
  /** What the last reload brought, to skip redrawing everything when nothing changed. */
  const lastLoaded = useRef('');
  const me = session?.user.id ?? LOCAL_ME;

  // ---------- cloud ----------
  const refresh = useCallback(async () => {
    if (!remote) return;
    const { pollMs } = remote;
    const user = sessionRef.current?.user;
    const apply = (part: Loaded) => {
      if (part.chapters) setChapters(part.chapters);
      if (part.memories) setMemories(part.memories);
      if (part.entries) setEntries(part.entries);
      if (part.comments) setComments(part.comments);
      if (part.hearts) setHearts(part.hearts);
      if (part.bucket) setBucket(part.bucket);
      if (part.todos) setTodos(part.todos);
      if (part.savings) setSavings(part.savings);
      if (part.people) setPeople(part.people);
      if (part.missing) setMissing(part.missing);
    };

    // Reloading in the background must not undo something you did while it was under way: then load again.
    for (let attempt = 0; attempt < 3; attempt++) {
      const before = saved.current;
      let outdated = false;
      const message = await remote.load(user, (part) => {
        if (pollMs) {
          if (sessionRef.current?.user.id !== user?.id) return; // signed out meanwhile
          outdated = saving.current > 0 || saved.current !== before;
          const json = JSON.stringify(part);
          if (outdated || json === lastLoaded.current) return;
          lastLoaded.current = json;
        }
        apply(part);
      });
      if (pollMs && sessionRef.current?.user.id !== user?.id) return;
      setError(message);
      if (message) return;
      if (outdated) continue;
      serverLoaded.current = true;
      lastRefresh.current = Date.now();
      return;
    }
  }, []);

  /** Waits for a change to reach the server, and lets `refresh` know about it. */
  const commit = async <T,>(work: Promise<T>): Promise<T> => {
    saving.current += 1;
    try {
      return await work;
    } finally {
      saving.current -= 1;
      saved.current += 1;
      lastLoaded.current = '';
    }
  };

  useEffect(() => {
    return remote?.watchSession(
      (next) => {
        setSession(next);
        setStatus(next ? 'ready' : 'signedOut');
      },
      () => setRecovering(true),
    );
  }, []);

  /** Remove comments and hearts that belonged to deleted items. */
  const dropTargets = (kind: Target, ids: Set<string>) => {
    setComments((prev) => prev.filter((c) => !(c.kind === kind && ids.has(c.targetId))));
    setHearts((prev) => prev.filter((h) => !(h.kind === kind && ids.has(h.targetId))));
  };

  // ---------- instant start + live sync ----------
  useEffect(() => {
    if (!remote || !session) return;
    const { cachePrefix, pollMs, staleMs } = remote;
    const key = `${cachePrefix}${session.user.id}`;
    serverLoaded.current = false;
    lastLoaded.current = '';

    // 1) Show what we had last time straight away (unless the server already answered)…
    AsyncStorage.getItem(key).then(
      (raw) => {
        if (!raw || serverLoaded.current) return;
        try {
          const snap = JSON.parse(raw) as Snapshot;
          if (snap.v !== SNAPSHOT_VERSION) return;
          setChapters(snap.chapters);
          setMemories(snap.memories);
          setEntries(snap.entries);
          setComments(snap.comments);
          setHearts(snap.hearts);
          setBucket(snap.bucket);
          setTodos(snap.todos);
          setSavings(snap.savings);
          setPeople(snap.people);
        } catch {
          // ignore a broken cache
        }
      },
      () => {},
    );
    // 2) …then fetch fresh data in the background.
    refresh();

    // 3) Live sync: apply each change your partner makes to just that row.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 400);
    };
    const byId = (id: string) => (x: { id: string }) => x.id === id;
    const without = (id: string) => <T extends { id: string }>(list: T[]) => list.filter((x) => x.id !== id);
    const put: { [K in keyof LiveItems]: (item: LiveItems[K]) => void } = {
      chapter: (c) => setChapters((prev) => upsertBy(prev, c, byId(c.id), (a, b) => a.startDate.localeCompare(b.startDate))),
      memory: (m) => setMemories((prev) => upsertBy(prev, m, byId(m.id), (a, b) => b.date.localeCompare(a.date))),
      entry: (e) => setEntries((prev) => upsertBy(prev, e, byId(e.id), (a, b) => b.date.localeCompare(a.date))),
      comment: (c) => setComments((prev) => upsertBy(prev, c, byId(c.id), (a, b) => a.createdAt.localeCompare(b.createdAt))),
      wish: (w) => setBucket((prev) => upsertBy(prev, w, byId(w.id), (a, b) => b.createdAt.localeCompare(a.createdAt))),
      todo: (t) => setTodos((prev) => upsertBy(prev, t, byId(t.id))),
      saving: (x) => setSavings((prev) => upsertBy(prev, x, byId(x.id))),
    };
    const drop: Record<keyof LiveItems, (id: string) => void> = {
      chapter: (id) => {
        setChapters(without(id));
        setMemories((prev) => prev.filter((m) => m.chapterId !== id));
      },
      memory: (id) => {
        setMemories(without(id));
        dropTargets('memory', new Set([id]));
      },
      entry: (id) => {
        setEntries(without(id));
        dropTargets('entry', new Set([id]));
      },
      comment: (id) => setComments(without(id)),
      wish: (id) => {
        setBucket(without(id));
        setTodos((prev) => prev.filter((t) => t.itemId !== id));
        setSavings((prev) => prev.filter((x) => x.itemId !== id));
        dropTargets('wish', new Set([id]));
      },
      todo: (id) => setTodos(without(id)),
      saving: (id) => setSavings(without(id)),
    };
    /** A reload that was already under way doesn't have this change yet: see `refresh`. */
    const noteChange = () => {
      saved.current += 1;
      lastLoaded.current = '';
    };
    const stopWatching = remote.watch({
      saved: (kind, item) => {
        noteChange();
        put[kind](item);
      },
      removed: (kind, id) => {
        noteChange();
        drop[kind](id);
      },
      heart: (h, on) => {
        noteChange();
        const same = (x: Heart) => x.kind === h.kind && x.targetId === h.targetId && x.userId === h.userId;
        setHearts((prev) => (!on ? prev.filter((x) => !same(x)) : prev.some(same) ? prev : [...prev, h]));
      },
      reloadSoon: refreshSoon,
    });
    const stopPolling = pollMs ? pollWhileVisible(pollMs, () => !remote?.isLive?.() && refresh()) : undefined;

    // 4) Coming back to the app after a while (phone was locked, tab in background): catch up.
    const stopListening = onReturn(() => {
      if (Date.now() - lastRefresh.current > staleMs) refresh();
    });

    return () => {
      clearTimeout(timer);
      stopListening();
      stopPolling?.();
      stopWatching();
    };
    // Only re-subscribe when the signed-in user changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, refresh]);

  // Keep a copy of the latest data on this device for the next instant start.
  useEffect(() => {
    if (!remote || !session || !serverLoaded.current) return;
    const key = `${remote.cachePrefix}${session.user.id}`;
    const t = setTimeout(() => {
      const snap: Snapshot = { v: SNAPSHOT_VERSION, chapters, memories, entries, comments, hearts, bucket, todos, savings, people };
      AsyncStorage.setItem(key, JSON.stringify(snap)).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, chapters, memories, entries, comments, hearts, bucket, todos, savings, people]);

  // ---------- local ----------
  useEffect(() => {
    if (remote) return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => {
        const saved: LocalState = raw ? JSON.parse(raw) : {};
        setChapters(saved.chapters ?? seedChapters);
        setMemories(saved.memories ?? seedMemories);
        setEntries(saved.entries ?? []);
        // Older demo data stored comments/hearts with `memoryId`.
        setComments(
          (saved.comments ?? []).map((c) =>
            c.kind ? c : { ...c, kind: 'memory' as const, targetId: (c as unknown as { memoryId: string }).memoryId },
          ),
        );
        setHearts(
          (saved.hearts ?? []).map((h) =>
            h.kind ? h : { kind: 'memory' as const, targetId: (h as unknown as { memoryId: string }).memoryId, userId: h.userId },
          ),
        );
        setBucket(saved.bucket ?? []);
        setTodos(saved.todos ?? []);
        setSavings(saved.savings ?? []);
        if (saved.people) setPeople(saved.people);
      })
      .catch(() => {
        setChapters(seedChapters);
        setMemories(seedMemories);
      })
      .finally(() => {
        localLoaded.current = true;
        setStatus('ready');
      });
  }, []);

  useEffect(() => {
    if (remote || !localLoaded.current) return;
    // Local photo URIs don't survive a reload on web, so they aren't persisted.
    const keep = (p?: string) => !!p && !/^(blob:|data:)/.test(p);
    const state: LocalState = {
      chapters,
      memories: memories.map((m) => ({ ...m, photos: m.photos.filter(keep) })),
      entries: entries.map((e) => ({ ...e, photos: e.photos.filter(keep) })),
      comments,
      hearts,
      bucket,
      todos,
      savings,
      people: Object.fromEntries(
        Object.entries(people).map(([k, p]) => [k, { ...p, avatar: keep(p.avatar) ? p.avatar : undefined }]),
      ),
    };
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(state)).catch(() => {});
  }, [chapters, memories, entries, comments, hearts, bucket, todos, savings, people]);


  // ---------- chapters ----------
  const sortChapters = (list: Chapter[]) => [...list].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const addChapter = async (c: ChapterInput) => {
    const created: Chapter = remote ? await commit(remote.addChapter(c)) : { ...c, id: localId('c') };
    setChapters((prev) => sortChapters([...prev.filter((x) => x.id !== created.id), created]));
    return created;
  };

  const updateChapter = async (id: string, c: ChapterInput) => {
    const updated: Chapter = remote ? await commit(remote.updateChapter(id, c)) : { ...c, id };
    setChapters((prev) => sortChapters(prev.map((x) => (x.id === id ? updated : x))));
  };

  const deleteChapter = async (id: string) => {
    const gone = new Set(memories.filter((m) => m.chapterId === id).map((m) => m.id));
    const photos = memories.filter((m) => gone.has(m.id)).flatMap((m) => m.photos);
    if (remote) {
      // Memories, notes and hearts are removed by "on delete cascade".
      await commit(remote.deleteChapter(id));
      await deletePhotos(photos);
    }
    setChapters((prev) => prev.filter((c) => c.id !== id));
    setMemories((prev) => prev.filter((m) => m.chapterId !== id));
    dropTargets('memory', gone);
  };

  // ---------- memories ----------
  const addMemory = async (m: MemoryInput) => {
    const created: Memory = remote ? await commit(remote.addMemory(m)) : { ...m, id: localId('m'), createdBy: LOCAL_ME };
    setMemories((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    return created;
  };

  const updateMemory = async (id: string, m: MemoryInput, removedPhotos: string[] = []) => {
    const current = memories.find((x) => x.id === id);
    let updated: Memory = { ...m, id, createdBy: current?.createdBy };
    if (remote) {
      updated = await commit(remote.updateMemory(id, m));
      await deletePhotos(removedPhotos);
    }
    setMemories((prev) => prev.map((x) => (x.id === id ? updated : x)));
  };

  const deleteMemory = async (id: string) => {
    const target = memories.find((m) => m.id === id);
    if (remote) {
      await commit(remote.deleteMemory(id));
      if (target) await deletePhotos(target.photos);
    }
    setMemories((prev) => prev.filter((m) => m.id !== id));
    dropTargets('memory', new Set([id]));
  };

  // ---------- diary ----------
  const saveEntry = async (e: { id?: string; date: string; body: string; photos: string[] }, removedPhotos: string[] = []) => {
    const now = new Date().toISOString();
    const existing = e.id ? entries.find((x) => x.id === e.id) : entries.find((x) => x.userId === me && x.date === e.date);
    let saved: Entry = {
      id: existing?.id ?? localId('e'),
      userId: me,
      date: e.date,
      body: e.body,
      photos: e.photos,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    if (remote) {
      const content = { date: e.date, body: e.body, photos: e.photos };
      saved = await commit(existing ? remote.updateEntry(existing.id, content) : remote.addEntry(content));
      await deletePhotos(removedPhotos);
    }
    setEntries((prev) => [saved, ...prev.filter((x) => x.id !== saved.id)].sort((a, b) => b.date.localeCompare(a.date)));
    return saved;
  };

  const deleteEntry = async (id: string) => {
    const target = entries.find((x) => x.id === id);
    if (remote) {
      await commit(remote.deleteEntry(id));
      if (target) await deletePhotos(target.photos);
    }
    setEntries((prev) => prev.filter((x) => x.id !== id));
    dropTargets('entry', new Set([id]));
  };

  // ---------- notes & hearts ----------
  const addComment = async (kind: Target, targetId: string, body: string) => {
    const text = body.trim();
    if (!text) return;
    const created: Comment = remote
      ? await commit(remote.addComment(kind, targetId, text))
      : { id: localId('cm'), kind, targetId, userId: me, body: text, createdAt: new Date().toISOString() };
    setComments((prev) => [...prev.filter((c) => c.id !== created.id), created]);
  };

  const deleteComment = async (id: string) => {
    const target = comments.find((c) => c.id === id);
    if (remote && target) await commit(remote.deleteComment(target.kind, id));
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleHeart = async (kind: HeartTarget, targetId: string) => {
    const isMine = (h: Heart) => h.kind === kind && h.targetId === targetId && h.userId === me;
    const mine = hearts.some(isMine);
    // Optimistic: flip first, roll back on error.
    const flip = (on: boolean) =>
      setHearts((prev) => (on ? [...prev.filter((h) => !isMine(h)), { kind, targetId, userId: me }] : prev.filter((h) => !isMine(h))));
    flip(!mine);
    if (!remote) return;
    try {
      await commit(remote.setHeart({ kind, targetId, userId: me }, !mine));
    } catch (e) {
      flip(mine);
      throw e;
    }
  };

  // ---------- bucket list ----------
  const addBucketItem = async (title: string) => {
    const text = title.trim();
    if (!text) return;
    const created: BucketItem = remote
      ? await commit(remote.addWish(text))
      : { id: localId('b'), title: text, done: false, createdBy: me, createdAt: new Date().toISOString() };
    setBucket((prev) => [created, ...prev.filter((b) => b.id !== created.id)]);
  };

  const updateBucketItem = async (id: string, patch: BucketDetails) => {
    if (remote) await commit(remote.updateWish(id, patch));
    setBucket((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  };

  const setBucketDone = async (id: string, done: boolean, memoryId?: string) => {
    const doneAt = done ? toISO(today()) : null;
    if (remote) await commit(remote.setWishDone(id, doneAt, memoryId));
    setBucket((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, done, doneAt: doneAt ?? undefined, memoryId: memoryId !== undefined ? memoryId : b.memoryId }
          : b,
      ),
    );
  };

  const deleteBucketItem = async (id: string) => {
    if (remote) await commit(remote.deleteWish(id));
    setBucket((prev) => prev.filter((b) => b.id !== id));
    setTodos((prev) => prev.filter((t) => t.itemId !== id));
    setSavings((prev) => prev.filter((x) => x.itemId !== id));
    dropTargets('wish', new Set([id]));
  };

  const addTodo = async (itemId: string, title: string, price?: number) => {
    const text = title.trim();
    if (!text) return;
    const created: WishTodo = remote
      ? await commit(remote.addTodo(itemId, text, price))
      : { id: localId('t'), itemId, title: text, price, done: false, createdBy: me };
    setTodos((prev) => [...prev.filter((t) => t.id !== created.id), created]);
  };

  const toggleTodo = async (id: string) => {
    const t = todos.find((x) => x.id === id);
    if (!t) return;
    setTodos((prev) => prev.map((x) => (x.id === id ? { ...x, done: !x.done } : x)));
    if (!remote) return;
    try {
      await commit(remote.setTodoDone(id, !t.done));
    } catch (e) {
      setTodos((prev) => prev.map((x) => (x.id === id ? { ...x, done: t.done } : x)));
      throw e;
    }
  };

  const deleteTodo = async (id: string) => {
    if (remote) await commit(remote.deleteTodo(id));
    setTodos((prev) => prev.filter((t) => t.id !== id));
  };

  const addSaving = async (itemId: string, amount: number, note?: string) => {
    if (!amount) return;
    const text = note?.trim() || undefined;
    const created: Saving = remote
      ? await commit(remote.addSaving(itemId, amount, text))
      : { id: localId('s'), itemId, userId: me, amount, note: text, createdAt: new Date().toISOString() };
    setSavings((prev) => [...prev.filter((x) => x.id !== created.id), created]);
  };

  const deleteSaving = async (id: string) => {
    if (remote) await commit(remote.deleteSaving(id));
    setSavings((prev) => prev.filter((x) => x.id !== id));
  };

  // ---------- people & auth ----------
  const setMyName = async (name: string) => {
    if (!remote) {
      setPeople((prev) => ({
        ...prev,
        [LOCAL_ME]: { ...prev[LOCAL_ME], name: name.trim() || 'You', initial: (name.trim() || 'Y').charAt(0).toUpperCase() },
      }));
      return;
    }
    if (!session) return;
    await commit(remote.setMyName(session.user.id, name.trim() || null));
    await refresh();
  };

  const setMyAvatar = async (uri: string) => {
    if (!remote) {
      setPeople((prev) => ({ ...prev, [LOCAL_ME]: { ...prev[LOCAL_ME], avatar: uri } }));
      return;
    }
    if (!session) return;
    const old = people[session.user.id]?.avatar;
    const path = await uploadPhoto(uri, `avatars/${session.user.id}`);
    try {
      await commit(remote.setMyAvatar(session.user.id, path));
    } catch (e) {
      await deletePhotos([path]);
      throw e;
    }
    if (old) await deletePhotos([old]);
    await refresh();
  };

  const signIn = async (email: string, password: string) => (remote ? remote.signIn(email, password) : null);

  const sendPasswordReset = async (email: string) => (remote ? remote.sendPasswordReset(email) : null);

  const changePassword = async (password: string, current?: string) => {
    if (!remote) return null;
    const message = await remote.changePassword(password, current);
    if (!message) setRecovering(false);
    return message;
  };

  const signOut = async () => {
    if (!remote) return;
    setRecovering(false);
    const uid = session?.user.id;
    await remote.signOut();
    serverLoaded.current = false;
    if (uid) AsyncStorage.removeItem(`${remote.cachePrefix}${uid}`).catch(() => {});
    clearPhotoUrlCache();
    setChapters([]);
    setMemories([]);
    setEntries([]);
    setComments([]);
    setHearts([]);
    setBucket([]);
    setTodos([]);
    setSavings([]);
    setPeople({});
  };

  return (
    <Ctx.Provider
      value={{
        mode,
        backend: remote?.info ?? null,
        status,
        session,
        me,
        chapters,
        memories,
        entries,
        comments,
        hearts,
        bucket,
        todos,
        savings,
        people,
        error,
        missing,
        addChapter,
        updateChapter,
        deleteChapter,
        addMemory,
        updateMemory,
        deleteMemory,
        saveEntry,
        deleteEntry,
        addComment,
        deleteComment,
        toggleHeart,
        addBucketItem,
        updateBucketItem,
        setBucketDone,
        deleteBucketItem,
        addTodo,
        toggleTodo,
        deleteTodo,
        addSaving,
        deleteSaving,
        setMyName,
        setMyAvatar,
        signIn,
        sendPasswordReset,
        changePassword,
        recovering,
        signOut,
        refresh,
      }}>
      {children}
    </Ctx.Provider>
  );
}

export function useMemories() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useMemories must be used inside <MemoriesProvider>');
  return ctx;
}

export const byDateDesc = (a: Memory, b: Memory) => b.date.localeCompare(a.date);
export const byDateAsc = (a: Memory, b: Memory) => a.date.localeCompare(b.date);

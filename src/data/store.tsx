import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { couple } from '@/config';
import type { Tone } from '@/constants/theme';
import { deletePhotos, uploadPhoto } from '@/lib/photos';
import { supabase } from '@/lib/supabase';
import { toISO, today } from '@/utils/date';

import { seedChapters, seedMemories, type Chapter, type Memory } from './seed';

export type { Chapter, Memory };
export type Mode = 'cloud' | 'local';
export type Status = 'loading' | 'signedOut' | 'ready';
export type Person = { id: string; name: string; initial: string; tone: Tone; avatar?: string };
export type Comment = { id: string; memoryId: string; userId: string; body: string; createdAt: string };
export type Heart = { memoryId: string; userId: string };
export type BucketItem = {
  id: string;
  title: string;
  done: boolean;
  doneAt?: string;
  memoryId?: string;
  createdBy?: string;
  createdAt: string;
};

type ChapterInput = Omit<Chapter, 'id'>;
type MemoryInput = Omit<Memory, 'id' | 'createdBy'>;

type Store = {
  mode: Mode;
  status: Status;
  session: Session | null;
  /** Current user id ("local" in demo mode). */
  me: string;
  chapters: Chapter[];
  memories: Memory[];
  comments: Comment[];
  hearts: Heart[];
  bucket: BucketItem[];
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
  addComment: (memoryId: string, body: string) => Promise<void>;
  deleteComment: (id: string) => Promise<void>;
  toggleHeart: (memoryId: string) => Promise<void>;
  addBucketItem: (title: string) => Promise<void>;
  setBucketDone: (id: string, done: boolean, memoryId?: string) => Promise<void>;
  deleteBucketItem: (id: string) => Promise<void>;
  setMyName: (name: string) => Promise<void>;
  setMyAvatar: (uri: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const LOCAL_KEY = 'our-memories/v1';
const LOCAL_ME = 'local';
const PERSON_TONES: Tone[] = ['sky', 'rose'];

// ---------- DB row mapping ----------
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
type CommentRow = { id: string; memory_id: string; user_id: string; body: string; created_at: string };
type HeartRow = { memory_id: string; user_id: string };
type BucketRow = {
  id: string;
  title: string;
  done: boolean;
  done_at: string | null;
  memory_id: string | null;
  created_by: string | null;
  created_at: string;
};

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
const toComment = (r: CommentRow): Comment => ({
  id: r.id,
  memoryId: r.memory_id,
  userId: r.user_id,
  body: r.body,
  createdAt: r.created_at,
});
const toBucket = (r: BucketRow): BucketItem => ({
  id: r.id,
  title: r.title,
  done: r.done,
  doneAt: r.done_at ?? undefined,
  memoryId: r.memory_id ?? undefined,
  createdBy: r.created_by ?? undefined,
  createdAt: r.created_at,
});

function toPeople(rows: MemberRow[], me?: { id: string; email?: string }): Record<string, Person> {
  const out: Record<string, Person> = {};
  rows.forEach((r, i) => {
    const fallback = r.user_id === me?.id ? (me.email?.split('@')[0] ?? 'Me') : (couple.initials[i] ?? '?');
    const name = r.name?.trim() || fallback;
    out[r.user_id] = {
      id: r.user_id,
      name,
      initial: name.charAt(0).toUpperCase(),
      tone: PERSON_TONES[i % 2],
      avatar: r.avatar_path ?? undefined,
    };
  });
  return out;
}

const LOCAL_PEOPLE: Record<string, Person> = {
  [LOCAL_ME]: { id: LOCAL_ME, name: 'You', initial: couple.initials[0], tone: 'sky' },
};

/**
 * One store, two backends:
 * - cloud: Supabase (shared between both of you, live sync) — when env vars are set
 * - local: AsyncStorage/localStorage on this device only — demo mode
 */
export function MemoriesProvider({ children }: { children: ReactNode }) {
  const mode: Mode = supabase ? 'cloud' : 'local';
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [hearts, setHearts] = useState<Heart[]>([]);
  const [bucket, setBucket] = useState<BucketItem[]>([]);
  const [people, setPeople] = useState<Record<string, Person>>(supabase ? {} : LOCAL_PEOPLE);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const localLoaded = useRef(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;
  const hasSongUrl = useRef(true);
  const me = session?.user.id ?? LOCAL_ME;

  // ---------- cloud ----------
  const refresh = useCallback(async () => {
    if (!supabase) return;
    const db = supabase;
    const [c, m] = await Promise.all([
      db.from('chapters').select('*').order('start_date'),
      db.from('memories').select('*').order('date', { ascending: false }),
    ]);
    if (c.error || m.error) {
      setError((c.error ?? m.error)!.message);
      return;
    }
    setError(null);
    setChapters((c.data as ChapterRow[]).map(toChapter));
    const memRows = m.data as MemoryRow[];
    setMemories(memRows.map(toMemory));

    // Everything below needs the migrations; degrade gracefully if they haven't been run.
    const miss = new Set<string>();
    if (memRows.length && !('song_url' in memRows[0])) miss.add('003_together.sql');
    hasSongUrl.current = !(memRows.length && !('song_url' in memRows[0]));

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
      const user = sessionRef.current?.user;
      setPeople(toPeople(members.data as MemberRow[], user ? { id: user.id, email: user.email } : undefined));
    }

    const [cm, hr, bk] = await Promise.all([
      db.from('comments').select('*').order('created_at'),
      db.from('reactions').select('memory_id, user_id'),
      db.from('bucket_items').select('*').order('created_at', { ascending: false }),
    ]);
    if (cm.error || hr.error || bk.error) miss.add('003_together.sql');
    setComments(cm.error ? [] : (cm.data as CommentRow[]).map(toComment));
    setHearts(hr.error ? [] : (hr.data as HeartRow[]).map((r) => ({ memoryId: r.memory_id, userId: r.user_id })));
    setBucket(bk.error ? [] : (bk.data as BucketRow[]).map(toBucket));
    setMissing([...miss]);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    client.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setStatus(data.session ? 'ready' : 'signedOut');
    });
    const { data: sub } = client.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setStatus(s ? 'ready' : 'signedOut');
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session) return;
    const client = supabase;
    refresh();
    // Live sync: when your partner changes something, refetch (debounced).
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 300);
    };
    const channel = client.channel('db-changes');
    for (const table of ['memories', 'chapters', 'comments', 'reactions', 'bucket_items', 'members']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, schedule);
    }
    channel.subscribe();
    return () => {
      clearTimeout(timer);
      client.removeChannel(channel);
    };
    // Only re-subscribe when the signed-in user changes, not on every token refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id, refresh]);

  // ---------- local ----------
  useEffect(() => {
    if (supabase) return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => {
        if (raw) {
          const saved = JSON.parse(raw) as Partial<{
            chapters: Chapter[];
            memories: Memory[];
            comments: Comment[];
            hearts: Heart[];
            bucket: BucketItem[];
            people: Record<string, Person>;
          }>;
          setChapters(saved.chapters ?? seedChapters);
          setMemories(saved.memories ?? seedMemories);
          setComments(saved.comments ?? []);
          setHearts(saved.hearts ?? []);
          setBucket(saved.bucket ?? []);
          if (saved.people) setPeople(saved.people);
        } else {
          setChapters(seedChapters);
          setMemories(seedMemories);
        }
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
    if (supabase || !localLoaded.current) return;
    // Local photo URIs don't survive a reload on web, so they aren't persisted.
    const keep = (p?: string) => !!p && !/^(blob:|data:)/.test(p);
    const slim = memories.map((m) => ({ ...m, photos: m.photos.filter(keep) }));
    const slimPeople = Object.fromEntries(
      Object.entries(people).map(([k, p]) => [k, { ...p, avatar: keep(p.avatar) ? p.avatar : undefined }]),
    );
    AsyncStorage.setItem(
      LOCAL_KEY,
      JSON.stringify({ chapters, memories: slim, comments, hearts, bucket, people: slimPeople }),
    ).catch(() => {});
  }, [chapters, memories, comments, hearts, bucket, people]);

  // ---------- chapters ----------
  const sortChapters = (list: Chapter[]) => [...list].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const addChapter = async (c: ChapterInput) => {
    let created: Chapter = { ...c, id: `c${Date.now()}` };
    if (supabase) {
      const { data, error: e } = await supabase.from('chapters').insert(chapterRow(c)).select().single();
      if (e) throw e;
      created = toChapter(data as ChapterRow);
    }
    setChapters((prev) => sortChapters([...prev.filter((x) => x.id !== created.id), created]));
    return created;
  };

  const updateChapter = async (id: string, c: ChapterInput) => {
    let updated: Chapter = { ...c, id };
    if (supabase) {
      const { data, error: e } = await supabase.from('chapters').update(chapterRow(c)).eq('id', id).select().single();
      if (e) throw e;
      updated = toChapter(data as ChapterRow);
    }
    setChapters((prev) => sortChapters(prev.map((x) => (x.id === id ? updated : x))));
  };

  const deleteChapter = async (id: string) => {
    const gone = new Set(memories.filter((m) => m.chapterId === id).map((m) => m.id));
    const photos = memories.filter((m) => gone.has(m.id)).flatMap((m) => m.photos);
    if (supabase) {
      // Memories, comments and hearts are removed by "on delete cascade".
      const { error: e } = await supabase.from('chapters').delete().eq('id', id);
      if (e) throw e;
      await deletePhotos(photos);
    }
    setChapters((prev) => prev.filter((c) => c.id !== id));
    setMemories((prev) => prev.filter((m) => m.chapterId !== id));
    setComments((prev) => prev.filter((c) => !gone.has(c.memoryId)));
    setHearts((prev) => prev.filter((h) => !gone.has(h.memoryId)));
  };

  // ---------- memories ----------
  const addMemory = async (m: MemoryInput) => {
    let created: Memory = { ...m, id: `m${Date.now()}`, createdBy: supabase ? undefined : LOCAL_ME };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('memories')
        .insert(memoryRow(m, hasSongUrl.current))
        .select()
        .single();
      if (e) throw e;
      created = toMemory(data as MemoryRow);
    }
    setMemories((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
    return created;
  };

  const updateMemory = async (id: string, m: MemoryInput, removedPhotos: string[] = []) => {
    const current = memories.find((x) => x.id === id);
    let updated: Memory = { ...m, id, createdBy: current?.createdBy };
    if (supabase) {
      const { data, error: e } = await supabase
        .from('memories')
        .update(memoryRow(m, hasSongUrl.current))
        .eq('id', id)
        .select()
        .single();
      if (e) throw e;
      updated = toMemory(data as MemoryRow);
      await deletePhotos(removedPhotos);
    }
    setMemories((prev) => prev.map((x) => (x.id === id ? updated : x)));
  };

  const deleteMemory = async (id: string) => {
    const target = memories.find((m) => m.id === id);
    if (supabase) {
      const { error: e } = await supabase.from('memories').delete().eq('id', id);
      if (e) throw e;
      if (target) await deletePhotos(target.photos);
    }
    setMemories((prev) => prev.filter((m) => m.id !== id));
    setComments((prev) => prev.filter((c) => c.memoryId !== id));
    setHearts((prev) => prev.filter((h) => h.memoryId !== id));
  };

  // ---------- comments & hearts ----------
  const addComment = async (memoryId: string, body: string) => {
    const text = body.trim();
    if (!text) return;
    let created: Comment = { id: `cm${Date.now()}`, memoryId, userId: me, body: text, createdAt: new Date().toISOString() };
    if (supabase) {
      const { data, error: e } = await supabase.from('comments').insert({ memory_id: memoryId, body: text }).select().single();
      if (e) throw e;
      created = toComment(data as CommentRow);
    }
    setComments((prev) => [...prev.filter((c) => c.id !== created.id), created]);
  };

  const deleteComment = async (id: string) => {
    if (supabase) {
      const { error: e } = await supabase.from('comments').delete().eq('id', id);
      if (e) throw e;
    }
    setComments((prev) => prev.filter((c) => c.id !== id));
  };

  const toggleHeart = async (memoryId: string) => {
    const mine = hearts.some((h) => h.memoryId === memoryId && h.userId === me);
    // Optimistic: flip first, roll back on error.
    setHearts((prev) =>
      mine ? prev.filter((h) => !(h.memoryId === memoryId && h.userId === me)) : [...prev, { memoryId, userId: me }],
    );
    if (!supabase) return;
    const { error: e } = mine
      ? await supabase.from('reactions').delete().eq('memory_id', memoryId).eq('user_id', me)
      : await supabase.from('reactions').insert({ memory_id: memoryId });
    if (e) {
      setHearts((prev) =>
        mine ? [...prev, { memoryId, userId: me }] : prev.filter((h) => !(h.memoryId === memoryId && h.userId === me)),
      );
      throw e;
    }
  };

  // ---------- bucket list ----------
  const addBucketItem = async (title: string) => {
    const text = title.trim();
    if (!text) return;
    let created: BucketItem = { id: `b${Date.now()}`, title: text, done: false, createdBy: me, createdAt: new Date().toISOString() };
    if (supabase) {
      const { data, error: e } = await supabase.from('bucket_items').insert({ title: text }).select().single();
      if (e) throw e;
      created = toBucket(data as BucketRow);
    }
    setBucket((prev) => [created, ...prev.filter((b) => b.id !== created.id)]);
  };

  const setBucketDone = async (id: string, done: boolean, memoryId?: string) => {
    const patch = {
      done,
      done_at: done ? toISO(today()) : null,
      ...(memoryId !== undefined ? { memory_id: memoryId } : null),
    };
    if (supabase) {
      const { error: e } = await supabase.from('bucket_items').update(patch).eq('id', id);
      if (e) throw e;
    }
    setBucket((prev) =>
      prev.map((b) =>
        b.id === id
          ? { ...b, done, doneAt: patch.done_at ?? undefined, memoryId: memoryId !== undefined ? memoryId : b.memoryId }
          : b,
      ),
    );
  };

  const deleteBucketItem = async (id: string) => {
    if (supabase) {
      const { error: e } = await supabase.from('bucket_items').delete().eq('id', id);
      if (e) throw e;
    }
    setBucket((prev) => prev.filter((b) => b.id !== id));
  };

  // ---------- people & auth ----------
  const setMyName = async (name: string) => {
    if (!supabase) {
      setPeople((prev) => ({ ...prev, [LOCAL_ME]: { ...prev[LOCAL_ME], name: name.trim() || 'You', initial: (name.trim() || 'Y').charAt(0).toUpperCase() } }));
      return;
    }
    if (!session) return;
    const { error: e } = await supabase.from('members').update({ name: name.trim() || null }).eq('user_id', session.user.id);
    if (e) throw e;
    await refresh();
  };

  const setMyAvatar = async (uri: string) => {
    if (!supabase) {
      setPeople((prev) => ({ ...prev, [LOCAL_ME]: { ...prev[LOCAL_ME], avatar: uri } }));
      return;
    }
    if (!session) return;
    const old = people[session.user.id]?.avatar;
    const path = await uploadPhoto(uri, `avatars/${session.user.id}`);
    const { error: e } = await supabase.from('members').update({ avatar_path: path }).eq('user_id', session.user.id);
    if (e) {
      await deletePhotos([path]);
      throw e;
    }
    if (old) await deletePhotos([old]);
    await refresh();
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) return null;
    const { error: e } = await supabase.auth.signInWithPassword({ email, password });
    return e ? e.message : null;
  };

  const signOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setChapters([]);
    setMemories([]);
    setComments([]);
    setHearts([]);
    setBucket([]);
    setPeople({});
  };

  return (
    <Ctx.Provider
      value={{
        mode,
        status,
        session,
        me,
        chapters,
        memories,
        comments,
        hearts,
        bucket,
        people,
        error,
        missing,
        addChapter,
        updateChapter,
        deleteChapter,
        addMemory,
        updateMemory,
        deleteMemory,
        addComment,
        deleteComment,
        toggleHeart,
        addBucketItem,
        setBucketDone,
        deleteBucketItem,
        setMyName,
        setMyAvatar,
        signIn,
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

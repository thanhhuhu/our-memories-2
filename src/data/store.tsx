import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { couple } from '@/config';
import type { Tone } from '@/constants/theme';
import { deletePhotos } from '@/lib/photos';
import { supabase } from '@/lib/supabase';

import { seedChapters, seedMemories, type Chapter, type Memory } from './seed';

export type { Chapter, Memory };
export type Mode = 'cloud' | 'local';
export type Status = 'loading' | 'signedOut' | 'ready';
export type Person = { id: string; name: string; initial: string; tone: Tone };

type ChapterInput = Omit<Chapter, 'id'>;
type MemoryInput = Omit<Memory, 'id' | 'createdBy'>;

type Store = {
  mode: Mode;
  status: Status;
  session: Session | null;
  chapters: Chapter[];
  memories: Memory[];
  /** The two of you, keyed by auth user id (cloud mode). */
  people: Record<string, Person>;
  error: string | null;
  addChapter: (c: ChapterInput) => Promise<Chapter>;
  updateChapter: (id: string, c: ChapterInput) => Promise<void>;
  deleteChapter: (id: string) => Promise<void>;
  addMemory: (m: MemoryInput) => Promise<Memory>;
  /** `removedPhotos` are deleted from storage after the update succeeds. */
  updateMemory: (id: string, m: MemoryInput, removedPhotos?: string[]) => Promise<void>;
  deleteMemory: (id: string) => Promise<void>;
  setMyName: (name: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const LOCAL_KEY = 'our-memories/v1';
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
  photos: string[] | null;
  created_by: string | null;
};
type MemberRow = { user_id: string; name?: string | null };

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
  photos: r.photos ?? [],
  createdBy: r.created_by ?? undefined,
});
const memoryRow = (m: MemoryInput) => ({
  chapter_id: m.chapterId,
  title: m.title,
  date: m.date,
  location: m.location,
  story: m.story,
  tone: m.tone,
  song: m.song ?? null,
  photos: m.photos,
});

function toPeople(rows: MemberRow[], me?: { id: string; email?: string }): Record<string, Person> {
  const out: Record<string, Person> = {};
  rows.forEach((r, i) => {
    const fallback = r.user_id === me?.id ? (me.email?.split('@')[0] ?? 'Me') : (couple.initials[i] ?? '?');
    const name = r.name?.trim() || fallback;
    out[r.user_id] = { id: r.user_id, name, initial: name.charAt(0).toUpperCase(), tone: PERSON_TONES[i % 2] };
  });
  return out;
}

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
  const [people, setPeople] = useState<Record<string, Person>>({});
  const [error, setError] = useState<string | null>(null);
  const localLoaded = useRef(false);
  const sessionRef = useRef<Session | null>(null);
  sessionRef.current = session;

  // ---------- cloud ----------
  const refresh = useCallback(async () => {
    if (!supabase) return;
    const [c, m] = await Promise.all([
      supabase.from('chapters').select('*').order('start_date'),
      supabase.from('memories').select('*').order('date', { ascending: false }),
    ]);
    if (c.error || m.error) {
      setError((c.error ?? m.error)!.message);
      return;
    }
    setError(null);
    setChapters((c.data as ChapterRow[]).map(toChapter));
    setMemories((m.data as MemoryRow[]).map(toMemory));

    // Names need migration 002; fall back gracefully if it hasn't been run yet.
    let members = await supabase.from('members').select('user_id, name').order('created_at');
    if (members.error) members = (await supabase.from('members').select('user_id').order('created_at')) as typeof members;
    if (!members.error && members.data) {
      const user = sessionRef.current?.user;
      setPeople(toPeople(members.data as MemberRow[], user ? { id: user.id, email: user.email } : undefined));
    }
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
    // Live sync: when your partner changes something, refetch.
    const channel = client
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memories' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chapters' }, () => refresh())
      .subscribe();
    return () => {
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
          const saved = JSON.parse(raw) as { chapters: Chapter[]; memories: Memory[] };
          setChapters(saved.chapters);
          setMemories(saved.memories);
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
    const slim = memories.map((m) => ({ ...m, photos: m.photos.filter((p) => !/^(blob:|data:)/.test(p)) }));
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify({ chapters, memories: slim })).catch(() => {});
  }, [chapters, memories]);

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
    const photos = memories.filter((m) => m.chapterId === id).flatMap((m) => m.photos);
    if (supabase) {
      // Memories are removed by "on delete cascade".
      const { error: e } = await supabase.from('chapters').delete().eq('id', id);
      if (e) throw e;
      await deletePhotos(photos);
    }
    setChapters((prev) => prev.filter((c) => c.id !== id));
    setMemories((prev) => prev.filter((m) => m.chapterId !== id));
  };

  // ---------- memories ----------
  const addMemory = async (m: MemoryInput) => {
    let created: Memory = { ...m, id: `m${Date.now()}` };
    if (supabase) {
      const { data, error: e } = await supabase.from('memories').insert(memoryRow(m)).select().single();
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
      const { data, error: e } = await supabase.from('memories').update(memoryRow(m)).eq('id', id).select().single();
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
  };

  // ---------- people & auth ----------
  const setMyName = async (name: string) => {
    if (!supabase || !session) return;
    const { error: e } = await supabase.from('members').update({ name: name.trim() || null }).eq('user_id', session.user.id);
    if (e) throw e;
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
    setPeople({});
  };

  return (
    <Ctx.Provider
      value={{
        mode,
        status,
        session,
        chapters,
        memories,
        people,
        error,
        addChapter,
        updateChapter,
        deleteChapter,
        addMemory,
        updateMemory,
        deleteMemory,
        setMyName,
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

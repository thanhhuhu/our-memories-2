import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import type { Tone } from '@/constants/theme';
import { deletePhotos } from '@/lib/photos';
import { supabase } from '@/lib/supabase';

import { seedChapters, seedMemories, type Chapter, type Memory } from './seed';

export type { Chapter, Memory };
export type Mode = 'cloud' | 'local';
export type Status = 'loading' | 'signedOut' | 'ready';

type Store = {
  mode: Mode;
  status: Status;
  session: Session | null;
  chapters: Chapter[];
  memories: Memory[];
  error: string | null;
  addChapter: (c: Omit<Chapter, 'id'>) => Promise<Chapter>;
  addMemory: (m: Omit<Memory, 'id'>) => Promise<Memory>;
  deleteMemory: (id: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
const LOCAL_KEY = 'our-memories/v1';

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
};

const toChapter = (r: ChapterRow): Chapter => ({
  id: r.id,
  title: r.title,
  startDate: r.start_date,
  endDate: r.end_date ?? undefined,
  tone: r.tone as Tone,
  description: r.description,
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
});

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
  const [error, setError] = useState<string | null>(null);
  const localLoaded = useRef(false);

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
    // Live sync: when your partner adds something, refetch.
    const channel = client
      .channel('db-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'memories' }, () => refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chapters' }, () => refresh())
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [session, refresh]);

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

  // ---------- actions ----------
  const addChapter = async (c: Omit<Chapter, 'id'>) => {
    if (supabase) {
      const { data, error: e } = await supabase
        .from('chapters')
        .insert({ title: c.title, start_date: c.startDate, end_date: c.endDate ?? null, tone: c.tone, description: c.description })
        .select()
        .single();
      if (e) throw e;
      const created = toChapter(data as ChapterRow);
      setChapters((prev) => [...prev, created].sort((a, b) => a.startDate.localeCompare(b.startDate)));
      return created;
    }
    const created = { ...c, id: `c${Date.now()}` };
    setChapters((prev) => [...prev, created]);
    return created;
  };

  const addMemory = async (m: Omit<Memory, 'id'>) => {
    if (supabase) {
      const { data, error: e } = await supabase
        .from('memories')
        .insert({
          chapter_id: m.chapterId,
          title: m.title,
          date: m.date,
          location: m.location,
          story: m.story,
          tone: m.tone,
          song: m.song ?? null,
          photos: m.photos,
        })
        .select()
        .single();
      if (e) throw e;
      const created = toMemory(data as MemoryRow);
      setMemories((prev) => [created, ...prev.filter((x) => x.id !== created.id)]);
      return created;
    }
    const created = { ...m, id: `m${Date.now()}` };
    setMemories((prev) => [created, ...prev]);
    return created;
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
  };

  return (
    <Ctx.Provider
      value={{ mode, status, session, chapters, memories, error, addChapter, addMemory, deleteMemory, signIn, signOut, refresh }}>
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

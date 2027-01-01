import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { deletePhotos, uploadPhoto } from '@/lib/photos';
import { onReturn, pollWhileVisible } from '@/lib/visibility';

import { remote } from './remote';
import { useMemories } from './store';
import type { Snap } from './types';

export type { Snap };

type SnapStore = {
  snaps: Snap[];
  /** False until migration 005 has been run. */
  available: boolean;
  sendSnap: (uri: string, caption: string) => Promise<Snap>;
  deleteSnap: (id: string) => Promise<void>;
};

const Ctx = createContext<SnapStore | null>(null);
const LOCAL_KEY = 'our-memories/snaps/v1';

const newestFirst = (a: Snap, b: Snap) => b.createdAt.localeCompare(a.createdAt);

export function SnapsProvider({ children }: { children: ReactNode }) {
  const { session, me, mode } = useMemories();
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [available, setAvailable] = useState(true);
  const userId = session?.user.id;
  /** Goes up when we start and finish a change: a list asked for before that is out of date. */
  const changes = useRef(0);

  const load = useCallback(async () => {
    if (!remote) return;
    const before = changes.current;
    let list: Snap[] | null;
    try {
      list = await remote.loadSnaps();
    } catch {
      return; // no connection: keep what we have
    }
    if (remote.pollMs && changes.current !== before) return; // the next reload brings it
    setAvailable(!!list);
    if (list) setSnaps(list);
  }, []);

  // Cloud: load, then follow changes live.
  useEffect(() => {
    if (!remote || !userId) return;
    const { pollMs } = remote;
    load();
    const stopWatching = remote.watchSnaps(
      (snap) => setSnaps((prev) => [snap, ...prev.filter((x) => x.id !== snap.id)].sort(newestFirst)),
      (id) => setSnaps((prev) => prev.filter((x) => x.id !== id)),
    );
    // No live connection: look again from time to time, and when the app comes back.
    const stopPolling = pollMs ? pollWhileVisible(pollMs, load) : undefined;
    const stopListening = pollMs ? onReturn(load) : undefined;
    return () => {
      changes.current += 1; // an answer still on its way belongs to the old account
      stopWatching();
      stopPolling?.();
      stopListening?.();
      setSnaps([]); // signed out / switched account
    };
  }, [userId, load]);

  // Demo mode: keep them on this device.
  useEffect(() => {
    if (mode !== 'local') return;
    AsyncStorage.getItem(LOCAL_KEY)
      .then((raw) => raw && setSnaps(JSON.parse(raw) as Snap[]))
      .catch(() => {});
  }, [mode]);
  const saveLocal = (next: Snap[]) => {
    // Local photo URIs from the web don't survive a reload, so only keep the latest few.
    AsyncStorage.setItem(LOCAL_KEY, JSON.stringify(next.slice(0, 20))).catch(() => {});
  };

  const sendSnap = async (uri: string, caption: string) => {
    const text = caption.trim().slice(0, 120);
    if (!remote) {
      const s: Snap = { id: `s${Date.now()}`, userId: me, photo: uri, caption: text, createdAt: new Date().toISOString() };
      setSnaps((prev) => {
        const next = [s, ...prev];
        saveLocal(next);
        return next;
      });
      return s;
    }
    const path = await uploadPhoto(uri, `snaps/${me}`);
    let s: Snap;
    try {
      s = await remote.addSnap(path, text);
    } catch (e) {
      await deletePhotos([path]).catch(() => {});
      throw e;
    }
    changes.current += 1;
    setSnaps((prev) => [s, ...prev.filter((x) => x.id !== s.id)]);
    return s;
  };

  const deleteSnap = async (id: string) => {
    const snap = snaps.find((s) => s.id === id);
    setSnaps((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (!remote) saveLocal(next);
      return next;
    });
    if (!remote) return;
    changes.current += 1;
    try {
      await remote.deleteSnap(id);
    } catch (e) {
      if (snap) setSnaps((prev) => [snap, ...prev.filter((x) => x.id !== id)].sort(newestFirst));
      throw e;
    } finally {
      changes.current += 1;
    }
    if (snap) await deletePhotos([snap.photo]).catch(() => {});
  };

  return <Ctx.Provider value={{ snaps, available, sendSnap, deleteSnap }}>{children}</Ctx.Provider>;
}

export function useSnaps() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSnaps must be used inside <SnapsProvider>');
  return v;
}

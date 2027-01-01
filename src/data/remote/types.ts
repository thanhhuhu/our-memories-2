import type {
  BucketDetails,
  BucketItem,
  Chapter,
  ChapterInput,
  Comment,
  Data,
  Entry,
  EntryInput,
  Heart,
  HeartTarget,
  Memory,
  MemoryInput,
  Saving,
  Session,
  Snap,
  Target,
  WishTodo,
} from '../types';

/** What differs between the two backends, for the screens that have to explain it. */
export type BackendInfo = {
  /** Shown as "Synced with …". */
  name: string;
  /** A reset link doesn't sign in by itself: the new password does. */
  resetsSignedOut: boolean;
  /** Changing the password needs the current one. */
  asksCurrentPassword: boolean;
  minPassword: number;
  /** The app can add missing thumbnails itself ("Optimize photos"). */
  optimizesPhotos: boolean;
};

export type LiveItems = {
  chapter: Chapter;
  memory: Memory;
  entry: Entry;
  comment: Comment;
  wish: BucketItem;
  todo: WishTodo;
  saving: Saving;
};
/** How a live connection reports what the other person just did. */
export type LiveHandlers = {
  saved: <K extends keyof LiveItems>(kind: K, item: LiveItems[K]) => void;
  removed: (kind: keyof LiveItems, id: string) => void;
  heart: (heart: Heart, on: boolean) => void;
  reloadSoon: () => void;
};

export type Loaded = Partial<Data> & {
  /** Names of migrations that seem not to have been run yet. */
  missing?: string[];
};

/**
 * A server that keeps our data: Supabase or our own API. Every method throws when it fails,
 * except the sign-in ones, which return a message for the screen (or null).
 */
export interface Remote {
  info: BackendInfo;
  /** Where this backend's data is cached on the device. Different for each, so they never mix. */
  cachePrefix: string;
  /** While there is no live connection: reload this often (ms) when the app is visible. */
  pollMs?: number;
  /** Whether the live connection is up (then `pollMs` is not needed). */
  isLive?: () => boolean;
  /** Coming back to the app reloads when the data is older than this (ms). */
  staleMs: number;

  /** Reports the saved session first, then every change. Returns "stop". */
  watchSession(onSession: (session: Session | null) => void, onRecovery: () => void): () => void;
  signIn(email: string, password: string): Promise<string | null>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<string | null>;
  changePassword(password: string, current?: string): Promise<string | null>;

  /** Loads everything, handing over parts as they arrive. Returns an error message or null. */
  load(user: Session['user'] | undefined, apply: (part: Loaded) => void): Promise<string | null>;
  /** Live sync. Returns "stop". */
  watch(live: LiveHandlers): () => void;

  addChapter(c: ChapterInput): Promise<Chapter>;
  updateChapter(id: string, c: ChapterInput): Promise<Chapter>;
  deleteChapter(id: string): Promise<void>;
  addMemory(m: MemoryInput): Promise<Memory>;
  updateMemory(id: string, m: MemoryInput): Promise<Memory>;
  deleteMemory(id: string): Promise<void>;
  addEntry(e: EntryInput): Promise<Entry>;
  updateEntry(id: string, e: EntryInput): Promise<Entry>;
  deleteEntry(id: string): Promise<void>;
  addComment(kind: Target, targetId: string, body: string): Promise<Comment>;
  deleteComment(kind: Target, id: string): Promise<void>;
  setHeart(heart: Heart & { kind: HeartTarget }, on: boolean): Promise<void>;
  addWish(title: string): Promise<BucketItem>;
  updateWish(id: string, patch: BucketDetails): Promise<void>;
  setWishDone(id: string, doneAt: string | null, memoryId?: string): Promise<void>;
  deleteWish(id: string): Promise<void>;
  addTodo(itemId: string, title: string, price?: number): Promise<WishTodo>;
  setTodoDone(id: string, done: boolean): Promise<void>;
  deleteTodo(id: string): Promise<void>;
  addSaving(itemId: string, amount: number, note?: string): Promise<Saving>;
  deleteSaving(id: string): Promise<void>;
  setMyName(userId: string, name: string | null): Promise<void>;
  setMyAvatar(userId: string, path: string): Promise<void>;

  /** Newest first; null when snaps aren't set up on the server. */
  loadSnaps(): Promise<Snap[] | null>;
  watchSnaps(onSaved: (snap: Snap) => void, onRemoved: (id: string) => void, onMissed: () => void): () => void;
  addSnap(photo: string, caption: string): Promise<Snap>;
  deleteSnap(id: string): Promise<void>;
}

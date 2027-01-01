// HTTP client for our own backend (backend/): adds the token and turns failures into readable errors.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { API_URL } from './backend';

/** AsyncStorage is localStorage on web. One entry per server, so a token never goes to another one. */
const SESSION_KEY = `our-memories/api-session/${API_URL}`;

export type ApiUser = { id: string; email: string; name: string | null; avatarPath: string | null; createdAt: string };
export type ApiSession = { accessToken: string; user: ApiUser };

export class ApiError extends Error {
  constructor(
    /** 0 = no answer (offline, or the server is down). */
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let current: ApiSession | null = null;
/** The token to use right now, for the live connection. */
export const apiToken = () => current?.accessToken;

const listeners = new Set<(session: ApiSession | null) => void>();

function setSession(session: ApiSession | null) {
  current = session;
  const saved = session ? AsyncStorage.setItem(SESSION_KEY, JSON.stringify(session)) : AsyncStorage.removeItem(SESSION_KEY);
  saved.catch(() => {});
  listeners.forEach((tell) => tell(session));
}

type Options = { body?: unknown; form?: FormData; /** Sign-in: a 401 is a wrong password, not an old token. */ anonymous?: boolean };

export async function api<T = void>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, options: Options = {}): Promise<T> {
  const token = options.anonymous ? undefined : current?.accessToken;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let res: Response;
  let text: string;
  try {
    res = await fetch(API_URL + path, { method, headers, body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)) });
    text = await res.text();
  } catch {
    throw new ApiError(0, 'Can’t reach the server. Check your connection and try again.');
  }
  if (res.ok) return (text ? JSON.parse(text) : undefined) as T;

  // The token is no longer valid: another tab may have a newer one (after a new password). If not, sign out,
  // unless someone signed in again meanwhile.
  if (res.status === 401 && token && token === current?.accessToken) {
    const saved = await savedSession();
    if (saved && saved.accessToken !== token && token === current?.accessToken) {
      setSession(saved);
      return api<T>(method, path, options);
    }
    if (token === current?.accessToken) setSession(null);
  }
  throw new ApiError(res.status, messageOf(res.status, text));
}

function messageOf(status: number, text: string) {
  if (status === 429) return 'Too many tries. Wait a minute and try again.';
  if (status === 413) return 'This photo is too big (5 MB at most).';
  try {
    const { message } = JSON.parse(text) as { message?: string | string[] };
    if (message?.length) return [message].flat().join('\n');
  } catch {
    // not JSON
  }
  return `Server error (${status})`;
}

const savedSession = () =>
  AsyncStorage.getItem(SESSION_KEY)
    .then((raw) => (raw ? (JSON.parse(raw) as ApiSession) : null))
    .then((s) => (s?.accessToken && s.user?.id ? s : null))
    .catch(() => null);

/**
 * Reports the saved session straight away (so the app also opens offline), checks it with the
 * server in the background, then reports every change. Returns "stop".
 */
export function watchApiSession(tell: (session: ApiSession | null) => void): () => void {
  listeners.add(tell);
  savedSession().then(async (saved) => {
    if (!listeners.has(tell)) return;
    if (!saved) return tell(null);
    current = saved;
    tell(saved);
    // 401 → api() signs out. No connection → stay signed in with what we have.
    const user = await api<ApiUser>('GET', '/auth/me').catch(() => null);
    if (user && current?.accessToken === saved.accessToken) setSession({ ...saved, user });
  });
  return () => {
    listeners.delete(tell);
  };
}

export async function apiSignIn(email: string, password: string) {
  setSession(await api<ApiSession>('POST', '/auth/login', { body: { email, password }, anonymous: true }));
}

/** Signs out every other device; this one goes on with a new token. */
export async function apiChangePassword(currentPassword: string | undefined, newPassword: string) {
  setSession(await api<ApiSession>('POST', '/auth/password', { body: { currentPassword, newPassword } }));
}

/** `token` comes from the emailed link. Also signs in. */
export async function apiResetPassword(token: string, newPassword: string) {
  setSession(await api<ApiSession>('POST', '/auth/reset-password', { body: { token, newPassword }, anonymous: true }));
}

/** Tokens live on the device only, so forgetting it is enough. */
export const apiSignOut = () => setSession(null);

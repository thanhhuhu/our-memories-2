// Live connection (Socket.IO) to our own backend: it tells us about every change as it is saved.
import { io, type Socket } from 'socket.io-client';

import { api, apiToken } from './api';
import { API_URL } from './backend';

/** The same rows as in the API's answers; of something deleted only what identifies it. */
export type LiveEvent = { resource: string; op: 'create' | 'update' | 'delete'; row: unknown };
type Listener = {
  onChange: (event: LiveEvent) => void;
  /** Connected (again): whatever happened before this moment was not reported. */
  onConnect: () => void;
};

const RETRY_MS = 3_000;
const listeners = new Set<Listener>();
let socket: Socket | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;

export const isLive = () => !!socket?.connected;

/** Opens the connection for the first listener and closes it after the last one. Returns "stop". */
export function listenLive(listener: Listener): () => void {
  listeners.add(listener);
  if (!socket) open();
  else if (socket.connected) listener.onConnect();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    clearTimeout(retry);
    socket?.close();
    socket = null;
  };
}

function open() {
  // Asked again on every (re)connection, so a new token is picked up.
  const s = io(API_URL, { auth: (send) => send({ token: apiToken() }), reconnectionDelayMax: 30_000 });
  socket = s;
  s.on('connect', () => listeners.forEach((l) => l.onConnect()));
  s.on('changed', (event: LiveEvent) => listeners.forEach((l) => l.onChange(event)));

  // Socket.IO comes back by itself after a lost connection, but not when the server closed or refused it:
  // the password was changed (maybe right here, then the new token is on its way) or the token is too old.
  const later = (work: () => void) => {
    clearTimeout(retry);
    retry = setTimeout(() => socket === s && work(), RETRY_MS);
  };
  s.on('disconnect', () => !s.active && later(() => s.connect()));
  s.on('connect_error', () => {
    if (s.active) return;
    // Signs out when the token is really no longer valid; otherwise keep trying.
    api('GET', '/auth/me').then(
      () => later(() => s.connect()),
      () => later(() => s.connect()),
    );
  });
}

import { AppState, Platform } from 'react-native';

const isWeb = Platform.OS === 'web' && typeof document !== 'undefined';
const isVisible = () => (isWeb ? document.visibilityState === 'visible' : AppState.currentState === 'active');

/** Runs `fn` when the app comes back to the front (phone unlocked, tab opened again). Returns "stop". */
export function onReturn(fn: () => void): () => void {
  if (isWeb) {
    const check = () => document.visibilityState === 'visible' && fn();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }
  const sub = AppState.addEventListener('change', (state) => state === 'active' && fn());
  return () => sub.remove();
}

/** Runs `fn` every `ms`, but only while the app is visible. Returns "stop". */
export function pollWhileVisible(ms: number, fn: () => void): () => void {
  const timer = setInterval(() => isVisible() && fn(), ms);
  return () => clearInterval(timer);
}

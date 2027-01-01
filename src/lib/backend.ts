/**
 * Which server the app talks to:
 * - EXPO_PUBLIC_BACKEND=api → our own backend (the backend/ folder), at EXPO_PUBLIC_API_URL
 * - anything else           → Supabase (or the local demo mode when its keys are missing)
 */
export const usingApi = process.env.EXPO_PUBLIC_BACKEND?.trim().toLowerCase() === 'api';

/** No slash at the end. */
export const API_URL = (process.env.EXPO_PUBLIC_API_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');

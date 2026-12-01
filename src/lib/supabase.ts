import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const rawUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
// Keep only "https://xxxx.supabase.co" even if a path like /rest/v1/ was pasted.
const url = rawUrl ? new URL(rawUrl).origin : undefined;
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY?.trim();

/**
 * `null` when the env vars are missing → the app runs in local demo mode.
 * See `.env.example` and README.
 */
export const supabase =
  url && key
    ? createClient(url, key, {
        auth: {
          // Web uses localStorage automatically; native needs AsyncStorage.
          storage: Platform.OS === 'web' ? undefined : AsyncStorage,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: Platform.OS === 'web',
        },
      })
    : null;

export const PHOTO_BUCKET = 'photos';

// Signed URLs for private photos, cached for ~50 minutes.
const urlCache = new Map<string, { url: string; expires: number }>();

export async function getPhotoUrl(path: string): Promise<string | null> {
  if (/^(https?:|data:|blob:|file:)/.test(path)) return path;
  if (!supabase) return null;
  const hit = urlCache.get(path);
  if (hit && hit.expires > Date.now()) return hit.url;
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrl(path, 60 * 60);
  if (error || !data) return null;
  urlCache.set(path, { url: data.signedUrl, expires: Date.now() + 50 * 60 * 1000 });
  return data.signedUrl;
}

import { Platform } from 'react-native';

import { api } from './api';
import { API_URL, usingApi } from './backend';
import { PHOTO_BUCKET, supabase } from './supabase';

/** Links stay valid for 7 days on both servers. */
const VALID_SECONDS = 7 * 24 * 3600;
const CACHE_FOREVER = '31536000'; // photo paths never change, so browsers may keep them for a year

/** "a/123.jpg" → "a/123.thumb.jpg" (400px) */
export const thumbPathOf = (path: string) => path.replace(/(\.[a-z0-9]+)?$/i, '.thumb.jpg');

/** Where photos are kept: Supabase Storage or our own backend. */
export interface PhotoStorage {
  /** Where links are remembered on the device; different per server. */
  linkCacheKey: string;
  maxGifBytes: number;
  /** Uploads a photo and its thumbnail (made by `makeThumb`, unless the server does it). Returns the stored path. */
  upload(uri: string, folder: string, gif: boolean, makeThumb: () => Promise<string>): Promise<string>;
  /** Adds or replaces the thumbnail of a stored photo; missing when the server takes care of it. */
  uploadThumb?(path: string, thumbUri: string): Promise<void>;
  /** Deletes photos and their thumbnails; what is already gone is fine. */
  remove(paths: string[]): Promise<void>;
  /** One link per path, null when there is no such photo. Throws when the server can't be reached. */
  links(paths: string[]): Promise<(string | null)[]>;
}

// ---------- Supabase ----------
async function putObject(path: string, uri: string, upsert = false, contentType = 'image/jpeg') {
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase!.storage.from(PHOTO_BUCKET).upload(path, body, {
    contentType,
    cacheControl: CACHE_FOREVER,
    upsert,
  });
  if (error) throw error;
}

const supabaseStorage: PhotoStorage = {
  linkCacheKey: 'our-memories/photo-urls/v1',
  maxGifBytes: 8 * 1024 * 1024,
  async upload(uri, folder, gif, makeThumb) {
    const name = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (gif) {
      const path = `${name}.gif`;
      await putObject(path, uri, false, 'image/gif');
      return path;
    }
    const path = `${name}.jpg`;
    await putObject(path, uri);
    try {
      await putObject(thumbPathOf(path), await makeThumb());
    } catch {
      // A missing thumbnail is fine: lists fall back to the original.
    }
    return path;
  },
  uploadThumb: (path, thumbUri) => putObject(thumbPathOf(path), thumbUri, true),
  async remove(paths) {
    await supabase!.storage.from(PHOTO_BUCKET).remove([...paths, ...paths.map(thumbPathOf)]);
  },
  async links(paths) {
    const { data, error } = await supabase!.storage.from(PHOTO_BUCKET).createSignedUrls(paths, VALID_SECONDS);
    if (error) throw error;
    const results = (data ?? []) as { path: string | null; signedUrl: string | null; error: string | null }[];
    return paths.map((p, i) => {
      const item = results.find((x) => x.path === p) ?? results[i];
      return item && !item.error && item.signedUrl ? item.signedUrl : null;
    });
  },
};

// ---------- our own backend ----------
/** What the server accepts; one odd path must not fail the whole batch. */
const STORED_PATH = /^(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_-]+(?:\.thumb)?\.(?:jpe?g|png|webp|gif)$/i;

const apiStorage: PhotoStorage = {
  linkCacheKey: `our-memories/photo-urls/api/v1/${API_URL}`,
  maxGifBytes: 5 * 1024 * 1024,
  // The server makes the thumbnail, and serves the original while there is none.
  async upload(uri, folder, gif) {
    const form = new FormData();
    form.append('folder', folder);
    const [name, type] = gif ? ['photo.gif', 'image/gif'] : ['photo.jpg', 'image/jpeg'];
    if (Platform.OS === 'web') form.append('file', await (await fetch(uri)).blob(), name);
    else form.append('file', { uri, name, type } as unknown as Blob); // how React Native sends files
    return (await api<{ path: string }>('POST', '/photos', { form })).path;
  },
  async remove(paths) {
    await Promise.allSettled(paths.filter((p) => STORED_PATH.test(p)).map((p) => api('DELETE', `/photos/${p}`)));
  },
  async links(paths) {
    const valid = paths.filter((p) => STORED_PATH.test(p));
    if (valid.length === 0) return paths.map(() => null);
    const found = await api<{ path: string; url: string }[]>('POST', '/photos/urls', { body: { paths: valid } });
    const byPath = new Map(found.map((x) => [x.path, API_URL + x.url]));
    return paths.map((p) => byPath.get(p) ?? null);
  },
};

/** `null` in demo mode: photos stay on this device. */
export const photoStorage: PhotoStorage | null = usingApi ? apiStorage : supabase ? supabaseStorage : null;

import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { PHOTO_BUCKET, supabase } from './supabase';

export type PickedPhoto = { uri: string };

const MAX_SIDE = 1600; // px — keeps each photo around 200–400 KB

/** Opens the photo library and returns compressed JPEGs. */
export async function pickPhotos(limit = 10): Promise<PickedPhoto[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 1,
  });
  if (result.canceled) return [];

  const out: PickedPhoto[] = [];
  for (const asset of result.assets.slice(0, limit)) {
    const ctx = ImageManipulator.manipulate(asset.uri);
    const { width = 0, height = 0 } = asset;
    if (width > MAX_SIDE || height > MAX_SIDE) {
      ctx.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const image = await ctx.renderAsync();
    const saved = await image.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
    out.push({ uri: saved.uri });
  }
  return out;
}

/** Uploads one compressed photo to Supabase Storage and returns its storage path. */
export async function uploadPhoto(uri: string, folder: string): Promise<string> {
  if (!supabase) return uri; // local mode: keep the local URI
  const body = await (await fetch(uri)).arrayBuffer();
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, body, {
    contentType: 'image/jpeg',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function deletePhotos(paths: string[]) {
  if (!supabase || paths.length === 0) return;
  await supabase.storage.from(PHOTO_BUCKET).remove(paths);
}

/** Picks one photo and returns a 400×400 centre-cropped JPEG for a profile picture. */
export async function pickAvatar(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled || !result.assets[0]) return null;
  const { uri, width = 0, height = 0 } = result.assets[0];
  const ctx = ImageManipulator.manipulate(uri);
  if (width && height) {
    const side = Math.min(width, height);
    ctx.crop({ originX: Math.round((width - side) / 2), originY: Math.round((height - side) / 2), width: side, height: side });
  }
  ctx.resize({ width: 400 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
  return saved.uri;
}

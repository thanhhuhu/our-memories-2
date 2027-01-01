import { z } from 'zod';

/**
 * Where a photo is stored, e.g. "diary/<user id>/1700000000000-ab12cd.jpg": the same form
 * as in Supabase Storage, so migrated photos keep working. Folder and file names have no
 * dots, backslashes or "..", so a path can never leave the uploads folder.
 */
export const photoPath = z
  .string()
  .max(300)
  .regex(
    /^(?:[A-Za-z0-9_-]+\/)+[A-Za-z0-9_-]+(?:\.thumb)?\.(?:jpe?g|png|webp|gif)$/i,
    'Not a valid photo path',
  );

export const photoPaths = z.array(photoPath).max(200);

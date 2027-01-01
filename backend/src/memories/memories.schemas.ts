import { z } from 'zod';
import { day, patchOf, title } from '../common/validation.js';
import { photoPaths } from '../photos/photo-path.js';

export const createMemorySchema = z.object({
  chapterId: z.uuid(),
  title,
  date: day,
  location: z.string().max(200).optional(),
  story: z.string().optional(),
  tone: z.string().min(1).max(30).optional(),
  song: z.string().max(200).nullable().optional(),
  songUrl: z.string().max(1000).nullable().optional(),
  photos: photoPaths.optional(),
});
export type CreateMemory = z.infer<typeof createMemorySchema>;

export const updateMemorySchema = patchOf(createMemorySchema);
export type UpdateMemory = z.infer<typeof updateMemorySchema>;

import { z } from 'zod';
import { day, patchOf, title } from '../common/validation.js';

const fields = z.object({
  title,
  startDate: day,
  endDate: day.nullable().optional(),
  tone: z.string().min(1).max(30).optional(),
  description: z.string().optional(),
});

export const DATES_MESSAGE = 'endDate must not be before startDate';
/** "YYYY-MM-DD" strings sort like dates. */
export const datesInOrder = (c: {
  startDate: string;
  endDate?: string | null;
}) => !c.endDate || c.endDate >= c.startDate;

export const createChapterSchema = fields.refine(datesInOrder, {
  message: DATES_MESSAGE,
  path: ['endDate'],
});
export type CreateChapter = z.infer<typeof createChapterSchema>;

export const updateChapterSchema = patchOf(fields);
export type UpdateChapter = z.infer<typeof updateChapterSchema>;

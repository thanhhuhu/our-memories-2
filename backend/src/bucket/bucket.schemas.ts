import { z } from 'zod';
import { day, patchOf, title } from '../common/validation.js';

const vnd = z.number().int();

export const createItemSchema = z.object({
  title,
  done: z.boolean().optional(),
  doneAt: day.nullable().optional(),
  memoryId: z.uuid().nullable().optional(),
  place: z.string().max(300).nullable().optional(),
  targetDate: day.nullable().optional(),
  budget: vnd.min(0).nullable().optional(),
  // The app opens this link, so it must not be able to run code.
  link: z
    .string()
    .max(1000)
    .refine(
      (link) => !/^\s*(?:javascript|data|vbscript):/i.test(link),
      'Not a valid link',
    )
    .nullable()
    .optional(),
  note: z.string().max(5000).nullable().optional(),
});
export type CreateItem = z.infer<typeof createItemSchema>;
export const updateItemSchema = patchOf(createItemSchema);
export type UpdateItem = z.infer<typeof updateItemSchema>;

export const createTodoSchema = z.object({
  title,
  price: vnd.min(0).nullable().optional(),
  done: z.boolean().optional(),
});
export type CreateTodo = z.infer<typeof createTodoSchema>;
export const updateTodoSchema = patchOf(createTodoSchema);
export type UpdateTodo = z.infer<typeof updateTodoSchema>;

/** A negative amount takes money back out. */
export const createSavingSchema = z.object({
  amount: vnd.refine((amount) => amount !== 0, 'Must not be 0'),
  note: z.string().max(500).nullable().optional(),
});
export type CreateSaving = z.infer<typeof createSavingSchema>;

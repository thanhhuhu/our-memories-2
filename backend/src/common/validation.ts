import { z } from 'zod';

/** A calendar day, "YYYY-MM-DD". */
export const day = z.iso.date();
export const title = z.string().trim().min(1).max(200);

/** For PATCH bodies: every field optional, but at least one of them present. */
export const patchOf = <Shape extends z.ZodRawShape>(
  schema: z.ZodObject<Shape>,
) =>
  schema
    .partial()
    .refine((value) => Object.keys(value).length > 0, 'Nothing to update');

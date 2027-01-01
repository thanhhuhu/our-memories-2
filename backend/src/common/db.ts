import { type HttpException, NotFoundException } from '@nestjs/common';

/** The first row, or a 404 when the query matched nothing. */
export function firstOr404<T>(rows: T[], message = 'Not found'): T {
  if (rows.length === 0) throw new NotFoundException(message);
  return rows[0];
}

/** Runs a query and answers `error` when it points at a row that doesn't exist (foreign key violation). */
export async function orIfMissingParent<T>(
  query: PromiseLike<T>,
  error: HttpException,
): Promise<T> {
  try {
    return await query;
  } catch (e) {
    const { code, cause } = e as { code?: string; cause?: { code?: string } };
    if ((cause?.code ?? code) === '23503') throw error;
    throw e;
  }
}

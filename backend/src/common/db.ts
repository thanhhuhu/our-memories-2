import {
  ConflictException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';

/** The first row, or a 404 when the query matched nothing. */
export function firstOr404<T>(rows: T[], message = 'Not found'): T {
  if (rows.length === 0) throw new NotFoundException(message);
  return rows[0];
}

const pgCode = (e: unknown) => {
  const { code, cause } = e as { code?: string; cause?: { code?: string } };
  return cause?.code ?? code;
};

/** Runs a query and answers 409 when it would duplicate a unique row. */
export async function orIfTaken<T>(
  query: PromiseLike<T>,
  message: string,
): Promise<T> {
  try {
    return await query;
  } catch (e) {
    if (pgCode(e) === '23505') throw new ConflictException(message);
    throw e;
  }
}

/** Runs a query and answers `error` when it points at a row that doesn't exist (foreign key violation). */
export async function orIfMissingParent<T>(
  query: PromiseLike<T>,
  error: HttpException,
): Promise<T> {
  try {
    return await query;
  } catch (e) {
    if (pgCode(e) === '23503') throw error;
    throw e;
  }
}

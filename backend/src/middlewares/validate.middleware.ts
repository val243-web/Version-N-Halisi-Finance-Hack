import type { z, ZodTypeAny } from 'zod';
import { AppError } from '../utils/errors.ts';

export function parseBody<T extends ZodTypeAny>(schema: T, input: unknown): z.output<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.') || undefined,
      message: issue.message,
    }));
    throw new AppError(
      details[0]?.message || 'Les données fournies sont invalides.',
      400,
      'VALIDATION_ERROR',
      details
    );
  }
  return parsed.data;
}

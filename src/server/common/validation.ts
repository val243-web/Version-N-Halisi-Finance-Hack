import type { ZodType } from 'zod';
import { AppError } from './errors.ts';

export function parseDto<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({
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
  return result.data;
}

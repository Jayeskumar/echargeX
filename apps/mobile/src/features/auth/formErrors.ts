import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';

import { isApiError } from '@/api/errors';

/**
 * Map server-side validation errors (`ApiError.fieldErrors`, dot paths such as "email" or
 * "admin.email") onto react-hook-form fields. Unknown fields are ignored (the screen's Banner still
 * shows the summary message). Returns true when at least one field error was applied.
 */
export function applyServerFieldErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly FieldPath<T>[],
  options: { prefix?: string; focusFirst?: boolean } = {},
): boolean {
  if (!isApiError(error)) return false;
  const { prefix = '', focusFirst = true } = options;
  let applied = false;
  for (const fe of error.fieldErrors) {
    const path = prefix && fe.field.startsWith(prefix) ? fe.field.slice(prefix.length) : fe.field;
    const field = fields.find((f) => f === path);
    if (!field) continue;
    setError(field, { type: 'server', message: fe.message }, { shouldFocus: focusFirst && !applied });
    applied = true;
  }
  return applied;
}

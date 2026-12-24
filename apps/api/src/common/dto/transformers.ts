import { Transform } from 'class-transformer';

/** Query-string boolean: accepts true/false/1/0 (anything else is left for @IsBoolean to reject). */
export const ToBoolean = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  });

/** Query-string array: accepts `a,b,c` and/or repeated params (`?x=a&x=b`). */
export const ToArray = () =>
  Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === null || value === '') return undefined;
    const items: unknown[] = Array.isArray(value) ? (value as unknown[]) : [value];
    const parts: unknown[] = items.flatMap((v): unknown[] => (typeof v === 'string' ? v.split(',') : [v]));
    return parts.map((p): unknown => (typeof p === 'string' ? p.trim() : p)).filter((p) => p !== '');
  });

/** Trims strings; empty strings become undefined (treated as "not provided"). */
export const Trim = () =>
  Transform(({ value }: { value: unknown }) => {
    if (typeof value !== 'string') return value;
    const t = value.trim();
    return t === '' ? undefined : t;
  });

/** Lower-cases and trims e-mail addresses. */
export const NormalizeEmail = () =>
  Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value));

import i18n from '@/i18n';

/** Shared validation primitives for vendor forms (registration, business profile, station form). */

/** Indian GST identification number: 2-digit state code, PAN (5 letters, 4 digits, 1 letter), entity no., 'Z', checksum. */
export const GSTIN_REGEX = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
/** Permissive format for non-Indian tax / VAT ids. */
export const GENERIC_TAX_ID_REGEX = /^[A-Z0-9][A-Z0-9 .\-/]{3,29}$/i;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_REGEX = /^\+?[0-9][0-9 -]{6,17}$/;
export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const URL_REGEX = /^https?:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?([/?#]\S*)?$/i;
const IN_PIN_REGEX = /^[1-9]\d{5}$/;
const GENERIC_POSTAL_REGEX = /^[A-Z0-9][A-Z0-9 -]{1,9}$/i;

/** Translate a vendor-namespace validation message lazily (zod evaluates `error` at parse time). */
export const vtext = (key: string, opts: Record<string, string | number> = {}): string =>
  String(i18n.t(`vendor:validation.${key}`, { ...opts }));
export const vmsg = (key: string, opts: Record<string, string | number> = {}) => ({
  error: () => vtext(key, opts),
});

export function normalizeTaxId(taxId: string): string {
  return taxId.replace(/\s+/g, '').toUpperCase();
}

export function isValidTaxId(taxId: string, country: string): boolean {
  const v = normalizeTaxId(taxId);
  if (country === 'IN') return GSTIN_REGEX.test(v);
  return GENERIC_TAX_ID_REGEX.test(v);
}

export function isValidPostalCode(code: string, country: string): boolean {
  const v = code.trim();
  if (country === 'IN') return IN_PIN_REGEX.test(v);
  return GENERIC_POSTAL_REGEX.test(v);
}

/** Adds https:// when the scheme is missing; returns undefined for blank input. */
export function normalizeWebsite(url: string): string | undefined {
  const v = url.trim();
  if (!v) return undefined;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function isValidWebsite(url: string): boolean {
  const normalized = normalizeWebsite(url);
  return normalized === undefined || URL_REGEX.test(normalized);
}

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone.trim());
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}

/** Parses a user-entered decimal ("12.5", "12,5"); returns NaN for blank/invalid input. */
export function parseDecimal(text: string): number {
  const v = text.trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(v)) return Number.NaN;
  return Number(v);
}

export type PasswordScore = 0 | 1 | 2 | 3 | 4;

/** Lightweight, dependency-free strength estimate used by the strength meter. */
export function passwordStrength(pw: string): { score: PasswordScore; labelKey: 'empty' | 'weak' | 'fair' | 'good' | 'strong' } {
  if (!pw) return { score: 0, labelKey: 'empty' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < 8) score = Math.min(score, 1);
  if (/^(.)\1+$/.test(pw) || /^(password|12345678|qwerty)/i.test(pw)) score = 0;
  const s = Math.max(pw.length > 0 ? 1 : 0, Math.min(4, score)) as PasswordScore;
  const labelKey = s <= 1 ? 'weak' : s === 2 ? 'fair' : s === 3 ? 'good' : 'strong';
  return { score: s, labelKey };
}

/** Password policy: min 8 chars, at least one letter and one digit. */
export function meetsPasswordPolicy(pw: string): boolean {
  return pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

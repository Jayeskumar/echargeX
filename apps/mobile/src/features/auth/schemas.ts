import { z } from 'zod';

/**
 * Validation schemas for the auth flows (sign in / sign up / forgot password).
 *
 * Schemas are built by factories that take a translate function so that error messages are localised
 * (`createSignInSchema(t)`), while tests can pass the identity function and assert on message keys.
 * Form input and output types are identical (no transforms) so they bind cleanly to react-hook-form.
 */
export type Translate = (key: string, options?: Record<string, unknown>) => string;

const identity: Translate = (key) => key;

/** Pragmatic e-mail check (the API performs authoritative validation). */
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const PASSWORD_MIN_LENGTH = 8;
export const NAME_MAX_LENGTH = 80;

// ---------------------------------------------------------------------------
// Password policy & strength
// ---------------------------------------------------------------------------

export type PasswordRuleId = 'length' | 'letter' | 'digit';

export const PASSWORD_RULES: { id: PasswordRuleId; test: (pw: string) => boolean }[] = [
  { id: 'length', test: (pw) => pw.length >= PASSWORD_MIN_LENGTH },
  { id: 'letter', test: (pw) => /[A-Za-z]/.test(pw) },
  { id: 'digit', test: (pw) => /\d/.test(pw) },
];

export function unmetPasswordRules(pw: string): PasswordRuleId[] {
  return PASSWORD_RULES.filter((r) => !r.test(pw)).map((r) => r.id);
}

export type PasswordStrength = 0 | 1 | 2 | 3 | 4;
export const PASSWORD_STRENGTH_LABELS = ['empty', 'weak', 'fair', 'good', 'strong'] as const;

/**
 * Heuristic strength score: 0 = empty, 1 = weak … 4 = strong.
 * A password that fails the policy can never score above "weak".
 */
export function passwordStrength(pw: string): PasswordStrength {
  if (!pw) return 0;
  if (unmetPasswordRules(pw).length > 0) return 1;
  // Trivially repetitive passwords (e.g. "aaaa1111") are weak regardless of length.
  if (new Set(pw.toLowerCase()).size <= 4) return 1;
  let bonus = 0;
  if (pw.length >= 12) bonus++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) bonus++;
  if (/[^A-Za-z0-9]/.test(pw)) bonus++;
  if (pw.length >= 16) bonus++;
  // 0–1 bonus → fair, 2 → good, 3+ → strong.
  return (bonus >= 3 ? 4 : bonus === 2 ? 3 : 2) as PasswordStrength;
}

// ---------------------------------------------------------------------------
// Phone (optional) — Indian mobile numbers by default, any E.164 number accepted
// ---------------------------------------------------------------------------

const INDIAN_MOBILE_RE = /^(?:\+?91|0)?([6-9]\d{9})$/;
const E164_RE = /^\+[1-9]\d{7,14}$/;

/** Strip spaces, dashes, dots and brackets. */
function compactPhone(input: string): string {
  return input.replace(/[\s\-().]/g, '');
}

/**
 * Normalise a phone number to E.164. Bare 10-digit numbers are treated as Indian mobiles.
 * Returns null when the input is not a plausible phone number.
 *   normalizePhone('98765 43210')    → '+919876543210'
 *   normalizePhone('+44 20 7946 0958') → '+442079460958'
 */
export function normalizePhone(input: string): string | null {
  const compact = compactPhone(input.trim());
  if (!compact) return null;
  const indian = INDIAN_MOBILE_RE.exec(compact);
  if (indian && (!compact.startsWith('+') || compact.startsWith('+91'))) return `+91${indian[1]}`;
  if (E164_RE.test(compact)) return compact;
  return null;
}

/** Display format: "+91 98765 43210" for Indian numbers, E.164 otherwise. */
export function formatPhone(e164: string | null | undefined): string {
  if (!e164) return '';
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

const emailField = (t: Translate) =>
  z
    .string()
    .trim()
    .min(1, { error: t('validation.emailRequired'), abort: true })
    .max(254, t('validation.emailInvalid'))
    .regex(EMAIL_RE, t('validation.emailInvalid'));

const passwordPolicyField = (t: Translate) =>
  z
    .string()
    .min(PASSWORD_MIN_LENGTH, t('validation.passwordMin', { min: PASSWORD_MIN_LENGTH }))
    .max(128, t('validation.passwordMax'))
    .regex(/[A-Za-z]/, t('validation.passwordLetter'))
    .regex(/\d/, t('validation.passwordDigit'));

export function createSignInSchema(t: Translate = identity) {
  return z.object({
    email: emailField(t),
    // Sign-in never enforces the policy (legacy passwords must still work), only presence.
    password: z.string().min(1, t('validation.passwordRequired')),
  });
}
export type SignInValues = z.infer<ReturnType<typeof createSignInSchema>>;

export function createSignUpSchema(t: Translate = identity) {
  return z
    .object({
      name: z
        .string()
        .trim()
        .min(2, t('validation.nameMin'))
        .max(NAME_MAX_LENGTH, t('validation.nameMax', { max: NAME_MAX_LENGTH })),
      email: emailField(t),
      phone: z
        .string()
        .trim()
        .refine((v) => v === '' || normalizePhone(v) !== null, t('validation.phoneInvalid')),
      password: passwordPolicyField(t),
      confirmPassword: z.string().min(1, t('validation.confirmRequired')),
      acceptTerms: z.boolean().refine((v) => v, t('validation.termsRequired')),
    })
    .refine((v) => v.password === v.confirmPassword, {
      message: t('validation.passwordMismatch'),
      path: ['confirmPassword'],
    });
}
export type SignUpValues = z.infer<ReturnType<typeof createSignUpSchema>>;

export function createForgotPasswordSchema(t: Translate = identity) {
  return z.object({ email: emailField(t) });
}
export type ForgotPasswordValues = z.infer<ReturnType<typeof createForgotPasswordSchema>>;

/** Map validated sign-up form values to the API request (normalised email & phone). */
export function toRegisterRequest(v: SignUpValues): { name: string; email: string; password: string; phone?: string } {
  const phone = v.phone ? normalizePhone(v.phone) : null;
  return {
    name: v.name.trim(),
    email: v.email.trim().toLowerCase(),
    password: v.password,
    ...(phone ? { phone } : {}),
  };
}

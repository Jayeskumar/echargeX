import { safeRedirect } from './redirect';
import {
  createForgotPasswordSchema,
  createSignInSchema,
  createSignUpSchema,
  formatPhone,
  normalizePhone,
  passwordStrength,
  toRegisterRequest,
  unmetPasswordRules,
  type SignUpValues,
} from './schemas';

/** First issue message per field path (matches react-hook-form's default `firstError` criteria). */
const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) => {
  const out: Record<string, string> = {};
  for (const i of r.error?.issues ?? []) out[i.path.join('.')] ??= i.message;
  return out;
};

const validSignUp: SignUpValues = {
  name: 'Priya Sharma',
  email: 'Priya@Example.com ',
  phone: '',
  password: 'Charge2026',
  confirmPassword: 'Charge2026',
  acceptTerms: true,
};

describe('sign-in schema', () => {
  const schema = createSignInSchema();
  it('accepts valid credentials (trimming the email)', () => {
    const r = schema.safeParse({ email: '  driver@echargex.demo ', password: 'Demo@1234' });
    expect(r.success).toBe(true);
    expect(r.data?.email).toBe('driver@echargex.demo');
  });
  it('requires email and password with translated keys', () => {
    expect(issues(schema.safeParse({ email: '', password: '' }))).toEqual({
      email: 'validation.emailRequired',
      password: 'validation.passwordRequired',
    });
  });
  it('rejects malformed emails', () => {
    expect(issues(schema.safeParse({ email: 'not-an-email', password: 'x' })).email).toBe('validation.emailInvalid');
  });
  it('does not apply the sign-up password policy', () => {
    expect(schema.safeParse({ email: 'a@b.co', password: 'short' }).success).toBe(true);
  });
  it('uses the provided translate function', () => {
    const translated = createSignInSchema((k) => `T:${k}`).safeParse({ email: '', password: 'x' });
    expect(issues(translated).email).toBe('T:validation.emailRequired');
  });
});

describe('sign-up schema', () => {
  const schema = createSignUpSchema();
  it('accepts a valid registration', () => {
    expect(schema.safeParse(validSignUp).success).toBe(true);
  });
  it('enforces the password policy (min 8, letter, digit)', () => {
    expect(issues(schema.safeParse({ ...validSignUp, password: 'abc1', confirmPassword: 'abc1' })).password).toBe('validation.passwordMin');
    expect(issues(schema.safeParse({ ...validSignUp, password: 'abcdefgh', confirmPassword: 'abcdefgh' })).password).toBe('validation.passwordDigit');
    expect(issues(schema.safeParse({ ...validSignUp, password: '12345678', confirmPassword: '12345678' })).password).toBe('validation.passwordLetter');
  });
  it('requires matching passwords, accepted terms and a name', () => {
    const r = issues(schema.safeParse({ ...validSignUp, name: ' ', confirmPassword: 'Different1', acceptTerms: false }));
    expect(r.name).toBe('validation.nameMin');
    expect(r.acceptTerms).toBe('validation.termsRequired');
    // Cross-field refinements only run once the object shape is valid.
    expect(issues(schema.safeParse({ ...validSignUp, confirmPassword: 'Different1' })).confirmPassword).toBe('validation.passwordMismatch');
  });
  it('validates the optional phone number', () => {
    expect(schema.safeParse({ ...validSignUp, phone: '98765 43210' }).success).toBe(true);
    expect(issues(schema.safeParse({ ...validSignUp, phone: '12345' })).phone).toBe('validation.phoneInvalid');
  });
  it('maps to a normalised register request', () => {
    expect(toRegisterRequest({ ...validSignUp, phone: '098765-43210' })).toEqual({
      name: 'Priya Sharma',
      email: 'priya@example.com',
      password: 'Charge2026',
      phone: '+919876543210',
    });
    expect(toRegisterRequest(validSignUp)).not.toHaveProperty('phone');
  });
});

describe('forgot-password schema', () => {
  it('requires a valid email', () => {
    const schema = createForgotPasswordSchema();
    expect(schema.safeParse({ email: 'x@y.in' }).success).toBe(true);
    expect(schema.safeParse({ email: 'x@' }).success).toBe(false);
  });
});

describe('phone helpers', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['91-98765-43210', '+919876543210'],
    ['(0) 98765 43210', '+919876543210'],
    ['+44 20 7946 0958', '+442079460958'],
  ])('normalises %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });
  it.each(['', '12345', '5876543210', 'abcdefghij', '+0 123'])('rejects %p', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });
  it('formats Indian numbers for display', () => {
    expect(formatPhone('+919876543210')).toBe('+91 98765 43210');
    expect(formatPhone('+442079460958')).toBe('+442079460958');
    expect(formatPhone(undefined)).toBe('');
  });
});

describe('password strength', () => {
  it('scores passwords', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('abc')).toBe(1);
    expect(passwordStrength('aaaa1111')).toBe(1);
    expect(passwordStrength('charge2026')).toBe(2);
    expect(passwordStrength('Demo@1234')).toBe(3);
    expect(passwordStrength('Correct-Horse-Battery-9')).toBe(4);
  });
  it('lists unmet rules', () => {
    expect(unmetPasswordRules('abc')).toEqual(['length', 'digit']);
    expect(unmetPasswordRules('abcdefg1')).toEqual([]);
  });
});

describe('safeRedirect', () => {
  it('accepts in-app paths', () => {
    expect(safeRedirect('/station/abc')).toBe('/station/abc');
    expect(safeRedirect(['/favorites'])).toBe('/favorites');
    expect(safeRedirect('%2Fstation%2F42')).toBe('/station/42');
  });
  it.each([undefined, '', 'https://evil.example', '//evil.example', '/\\evil', '/sign-in', '/', 'javascript:alert(1)', '%E0%A4%A'])('rejects %p', (v) => {
    expect(safeRedirect(v)).toBeNull();
  });
});

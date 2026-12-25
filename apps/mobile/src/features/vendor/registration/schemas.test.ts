import { TERMS_VERSION } from '@echargex/shared';

import { isValidTaxId, passwordStrength } from '../validation';
import {
  accountSchema,
  businessSchema,
  contactSchema,
  emptyRegistration,
  mapRegistrationFieldErrors,
  reviewSchema,
  toRegisterVendorRequest,
  type RegistrationData,
} from './schemas';

const validBusiness = {
  name: 'Voltaro',
  legalName: 'Voltaro Energy Pvt Ltd',
  country: 'IN',
  taxId: '29ABCDE1234F1Z5',
  website: 'voltaro.in',
  brandColor: '#00A366',
  categories: ['CHARGING_NETWORK', 'EV_SERVICE'] as ('CHARGING_NETWORK' | 'EV_SERVICE')[],
};

const issuesFor = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  r.success ? [] : (r.error?.issues ?? []).map((i) => i.path.join('.'));

describe('GSTIN / tax id validation', () => {
  it.each(['29ABCDE1234F1Z5', '27AAPFU0939F1ZV', '07AAACB2894G1ZP'])('accepts valid GSTIN %s', (g) => {
    expect(isValidTaxId(g, 'IN')).toBe(true);
  });

  it.each([
    ['too short', '29ABCDE1234F1Z'],
    ['missing Z', '29ABCDE1234F1X5'],
    ['entity code 0', '29ABCDE1234F0Z5'],
    ['letters in state code', 'KAABCDE1234F1Z5'],
    ['VAT format', 'GB123456789'],
  ])('rejects invalid GSTIN (%s)', (_label, g) => {
    expect(isValidTaxId(g, 'IN')).toBe(false);
  });

  it('normalises case and spaces before validating', () => {
    expect(isValidTaxId(' 29abcde1234f1z5 ', 'IN')).toBe(true);
  });

  it('allows other formats outside India', () => {
    expect(isValidTaxId('GB123456789', 'GB')).toBe(true);
    expect(isValidTaxId('DE 123 456 789', 'DE')).toBe(true);
    expect(isValidTaxId('x', 'GB')).toBe(false);
  });
});

describe('businessSchema', () => {
  it('passes a complete Indian business', () => {
    expect(businessSchema.safeParse(validBusiness).success).toBe(true);
  });

  it('flags an invalid GSTIN on the taxId field with a helpful message', () => {
    const r = businessSchema.safeParse({ ...validBusiness, taxId: 'GB123456789' });
    expect(issuesFor(r)).toEqual(['taxId']);
    expect(r.error?.issues[0]?.message).toMatch(/GSTIN/);
  });

  it('accepts a VAT id when the country is not IN', () => {
    expect(businessSchema.safeParse({ ...validBusiness, country: 'GB', taxId: 'GB123456789' }).success).toBe(true);
  });

  it('validates the optional website and brand colour', () => {
    expect(businessSchema.safeParse({ ...validBusiness, website: '' }).success).toBe(true);
    expect(issuesFor(businessSchema.safeParse({ ...validBusiness, website: 'not a url' }))).toEqual(['website']);
    expect(issuesFor(businessSchema.safeParse({ ...validBusiness, brandColor: 'green' }))).toEqual(['brandColor']);
  });
});

describe('contactSchema', () => {
  const contact = {
    supportEmail: 'support@voltaro.in',
    supportPhone: '+91 80 4000 1234',
    line1: '12 MG Road',
    line2: '',
    city: 'Bengaluru',
    state: 'Karnataka',
    postalCode: '560001',
    country: 'IN',
  };
  it('requires a 6-digit PIN in India', () => {
    expect(contactSchema.safeParse(contact).success).toBe(true);
    expect(issuesFor(contactSchema.safeParse({ ...contact, postalCode: '56001' }))).toEqual(['postalCode']);
    expect(contactSchema.safeParse({ ...contact, postalCode: 'SW1A 1AA', country: 'GB' }).success).toBe(true);
  });
  it('validates email and phone', () => {
    expect(issuesFor(contactSchema.safeParse({ ...contact, supportEmail: 'nope', supportPhone: '12' })).sort()).toEqual(['supportEmail', 'supportPhone']);
  });
});

describe('accountSchema & password', () => {
  const account = { name: 'Asha Rao', email: 'asha@voltaro.in', phone: '', password: 'Charge2026', confirmPassword: 'Charge2026' };
  it('requires letters + digits, min 8', () => {
    expect(accountSchema.safeParse(account).success).toBe(true);
    expect(issuesFor(accountSchema.safeParse({ ...account, password: 'abcdefgh', confirmPassword: 'abcdefgh' }))).toEqual(['password']);
    expect(issuesFor(accountSchema.safeParse({ ...account, password: 'abc123', confirmPassword: 'abc123' }))).toEqual(['password']);
  });
  it('requires the confirmation to match', () => {
    expect(issuesFor(accountSchema.safeParse({ ...account, confirmPassword: 'Charge2025' }))).toEqual(['confirmPassword']);
  });
  it('scores password strength', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('abc').labelKey).toBe('weak');
    expect(passwordStrength('Charge2026').score).toBeGreaterThanOrEqual(2);
    expect(passwordStrength('Charge@2026-Fast').labelKey).toBe('strong');
  });
});

describe('reviewSchema', () => {
  it('requires accepting the terms', () => {
    expect(reviewSchema.safeParse({ acceptTerms: false }).success).toBe(false);
    expect(reviewSchema.safeParse({ acceptTerms: true }).success).toBe(true);
  });
});

describe('toRegisterVendorRequest', () => {
  it('maps and normalises wizard data to the API contract', () => {
    const data: RegistrationData = {
      business: { ...validBusiness, taxId: '29abcde1234f1z5', brandColor: '#00a366' },
      contact: {
        supportEmail: ' Support@Voltaro.IN ',
        supportPhone: '+91 80 4000 1234',
        line1: ' 12 MG Road ',
        line2: '  ',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560001',
        country: 'IN',
      },
      account: { name: ' Asha Rao ', email: 'Asha@Voltaro.in', phone: '', password: 'Charge2026', confirmPassword: 'Charge2026' },
      plan: { commissionPlan: 'GROWTH' },
    };
    expect(toRegisterVendorRequest(data)).toEqual({
      admin: { name: 'Asha Rao', email: 'asha@voltaro.in', password: 'Charge2026', phone: undefined },
      company: {
        name: 'Voltaro',
        legalName: 'Voltaro Energy Pvt Ltd',
        taxId: '29ABCDE1234F1Z5',
        website: 'https://voltaro.in',
        supportEmail: 'support@voltaro.in',
        supportPhone: '+91 80 4000 1234',
        brandColor: '#00A366',
        address: { line1: '12 MG Road', line2: undefined, city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
        categories: ['CHARGING_NETWORK', 'EV_SERVICE'],
      },
      commissionPlan: 'GROWTH',
      acceptedTermsVersion: TERMS_VERSION,
    });
  });

  it('starts with India defaults and prefill', () => {
    const d = emptyRegistration({ name: 'Ravi' });
    expect(d.business.country).toBe('IN');
    expect(d.account.name).toBe('Ravi');
    expect(d.business.categories).toEqual([]);
    expect(d.plan.commissionPlan).toBe('STARTER');
  });

  it('requires at least one category and keeps the canonical order', () => {
    expect(issuesFor(businessSchema.safeParse({ ...validBusiness, categories: [] }))).toEqual(['categories']);
    const d = emptyRegistration();
    const req = toRegisterVendorRequest({ ...d, business: { ...validBusiness, categories: ['EV_SERVICE', 'CHARGING_NETWORK'] } });
    expect(req.company.categories).toEqual(['CHARGING_NETWORK', 'EV_SERVICE']);
  });
});

describe('mapRegistrationFieldErrors', () => {
  it('routes API dot-paths to the owning step and field', () => {
    const r = mapRegistrationFieldErrors([
      { field: 'admin.email', message: 'Email taken' },
      { field: 'company.taxId', message: 'Bad GSTIN' },
      { field: 'company.address.postalCode', message: 'Bad PIN' },
      { field: 'company.supportPhone', message: 'Bad phone' },
      { field: 'acceptedTermsVersion', message: 'Outdated terms' },
    ]);
    expect(r.stepErrors).toEqual({
      account: { email: 'Email taken' },
      business: { taxId: 'Bad GSTIN' },
      contact: { postalCode: 'Bad PIN', supportPhone: 'Bad phone' },
    });
    expect(r.firstStep).toBe(0);
    expect(r.unmapped).toEqual(['Outdated terms']);
  });
});

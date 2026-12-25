import { COMMISSION_PLAN_IDS, PARTNER_CATEGORIES, TERMS_VERSION, type CommissionPlanId, type RegisterVendorRequest } from '@echargex/shared';
import { z } from 'zod';

import { DEFAULT_BRAND_COLOR } from '../constants';
import {
  HEX_COLOR_REGEX,
  isValidEmail,
  isValidPhone,
  isValidPostalCode,
  isValidTaxId,
  isValidWebsite,
  meetsPasswordPolicy,
  normalizeTaxId,
  normalizeWebsite,
  vmsg,
  vtext,
} from '../validation';

const required = (min: number, max: number, key = 'required') =>
  z.string().trim().min(min, vmsg(key, { min })).max(max, vmsg('tooLong', { max }));

const email = () => z.string().trim().min(1, vmsg('required')).refine(isValidEmail, vmsg('email'));
const phone = () => z.string().trim().min(1, vmsg('required')).refine(isValidPhone, vmsg('phone'));

// ---------------------------------------------------------------------------
// Step 1 — Business
// ---------------------------------------------------------------------------
export const businessSchema = z
  .object({
    name: required(2, 60, 'minChars'),
    legalName: required(2, 120, 'minChars'),
    country: z.string().regex(/^[A-Z]{2}$/, vmsg('country')),
    taxId: z.string().trim().min(1, vmsg('required')),
    website: z.string().trim().max(200, vmsg('tooLong', { max: 200 })).refine(isValidWebsite, vmsg('website')),
    brandColor: z.string().regex(HEX_COLOR_REGEX, vmsg('color')),
    /** Super app: what the brand offers (at least one). */
    categories: z.array(z.enum(PARTNER_CATEGORIES)).min(1, vmsg('categories')),
  })
  .superRefine((v, ctx) => {
    if (v.taxId && !isValidTaxId(v.taxId, v.country)) {
      ctx.addIssue({ code: 'custom', path: ['taxId'], message: vtext(v.country === 'IN' ? 'gstin' : 'taxId') });
    }
  });
export type BusinessValues = z.infer<typeof businessSchema>;

// ---------------------------------------------------------------------------
// Step 2 — Contact & address (country is carried over from step 1)
// ---------------------------------------------------------------------------
export const contactSchema = z
  .object({
    supportEmail: email(),
    supportPhone: phone(),
    line1: required(3, 120, 'minChars'),
    line2: z.string().trim().max(120, vmsg('tooLong', { max: 120 })),
    city: required(2, 60, 'minChars'),
    state: required(2, 60, 'minChars'),
    postalCode: z.string().trim().min(1, vmsg('required')),
    country: z.string().regex(/^[A-Z]{2}$/, vmsg('country')),
  })
  .superRefine((v, ctx) => {
    if (v.postalCode && !isValidPostalCode(v.postalCode, v.country)) {
      ctx.addIssue({ code: 'custom', path: ['postalCode'], message: vtext(v.country === 'IN' ? 'pin' : 'postalCode') });
    }
  });
export type ContactValues = z.infer<typeof contactSchema>;

// ---------------------------------------------------------------------------
// Step 3 — Admin account
// ---------------------------------------------------------------------------
export const accountSchema = z
  .object({
    name: required(2, 80, 'minChars'),
    email: email(),
    phone: z.string().trim().refine((v) => v === '' || isValidPhone(v), vmsg('phone')),
    password: z.string().min(1, vmsg('required')).refine(meetsPasswordPolicy, vmsg('passwordPolicy')),
    confirmPassword: z.string().min(1, vmsg('required')),
  })
  .superRefine((v, ctx) => {
    if (v.confirmPassword && v.password !== v.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: vtext('passwordMismatch') });
    }
  });
export type AccountValues = z.infer<typeof accountSchema>;

// ---------------------------------------------------------------------------
// Step 4 — Commission plan
// ---------------------------------------------------------------------------
export const planSchema = z.object({ commissionPlan: z.enum(COMMISSION_PLAN_IDS) });
export type PlanValues = z.infer<typeof planSchema>;

// ---------------------------------------------------------------------------
// Step 5 — Review & terms
// ---------------------------------------------------------------------------
export const reviewSchema = z.object({
  acceptTerms: z.boolean().refine((v) => v === true, vmsg('acceptTerms')),
});
export type ReviewValues = z.infer<typeof reviewSchema>;

export interface RegistrationData {
  business: BusinessValues;
  contact: ContactValues;
  account: AccountValues;
  plan: PlanValues;
}

export const REGISTRATION_STEPS = ['business', 'contact', 'account', 'plan', 'review'] as const;
export type RegistrationStep = (typeof REGISTRATION_STEPS)[number];

export const DEFAULT_PLAN: CommissionPlanId = 'STARTER';

export function emptyRegistration(prefill: { name?: string; phone?: string } = {}): RegistrationData {
  return {
    business: { name: '', legalName: '', country: 'IN', taxId: '', website: '', brandColor: DEFAULT_BRAND_COLOR, categories: [] },
    contact: { supportEmail: '', supportPhone: '', line1: '', line2: '', city: '', state: '', postalCode: '', country: 'IN' },
    account: { name: prefill.name ?? '', email: '', phone: prefill.phone ?? '', password: '', confirmPassword: '' },
    plan: { commissionPlan: DEFAULT_PLAN },
  };
}

const optional = (v: string): string | undefined => (v.trim() ? v.trim() : undefined);

/** Maps validated wizard data to the API contract. */
export function toRegisterVendorRequest(data: RegistrationData): RegisterVendorRequest {
  const { business, contact, account, plan } = data;
  return {
    admin: {
      name: account.name.trim(),
      email: account.email.trim().toLowerCase(),
      password: account.password,
      phone: optional(account.phone),
    },
    company: {
      name: business.name.trim(),
      legalName: business.legalName.trim(),
      taxId: normalizeTaxId(business.taxId),
      website: normalizeWebsite(business.website),
      supportEmail: contact.supportEmail.trim().toLowerCase(),
      supportPhone: contact.supportPhone.trim(),
      brandColor: business.brandColor.toUpperCase(),
      address: {
        line1: contact.line1.trim(),
        line2: optional(contact.line2),
        city: contact.city.trim(),
        state: contact.state.trim(),
        postalCode: contact.postalCode.trim().toUpperCase(),
        country: business.country,
      },
      categories: PARTNER_CATEGORIES.filter((c) => business.categories.includes(c)),
    },
    commissionPlan: plan.commissionPlan,
    acceptedTermsVersion: TERMS_VERSION,
  };
}

export type StepErrors = Partial<Record<'business' | 'contact' | 'account', Record<string, string>>>;

/** Maps API field paths (RegisterVendorRequest) to the wizard step + field that owns them. */
export function mapRegistrationFieldErrors(errors: { field: string; message: string }[]): { stepErrors: StepErrors; firstStep: number | null; unmapped: string[] } {
  const stepErrors: StepErrors = {};
  const unmapped: string[] = [];
  let firstStep: number | null = null;
  const put = (step: 'business' | 'contact' | 'account', field: string, message: string) => {
    stepErrors[step] = { ...(stepErrors[step] ?? {}), [field]: message };
    const idx = REGISTRATION_STEPS.indexOf(step);
    firstStep = firstStep === null ? idx : Math.min(firstStep, idx);
  };
  for (const { field, message } of errors) {
    const f = field.replace(/\[(\d+)\]/g, '.$1');
    if (f.startsWith('admin.')) put('account', f.slice('admin.'.length), message);
    else if (f.startsWith('company.address.')) put('contact', f.slice('company.address.'.length), message);
    else if (f === 'company.supportEmail' || f === 'company.supportPhone') put('contact', f.slice('company.'.length), message);
    else if (f.startsWith('company.categories')) put('business', 'categories', message);
    else if (f.startsWith('company.')) put('business', f.slice('company.'.length), message);
    else unmapped.push(message);
  }
  return { stepErrors, firstStep, unmapped };
}

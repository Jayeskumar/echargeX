import { PARTNER_CATEGORIES, type Vendor } from '@echargex/shared';
import { z } from 'zod';

import type { VendorProfileUpdate } from '@/api/types';

import { partnerCategories } from '../commerce/money';
import {
  HEX_COLOR_REGEX,
  isValidEmail,
  isValidPhone,
  isValidPostalCode,
  isValidTaxId,
  isValidWebsite,
  normalizeTaxId,
  normalizeWebsite,
  vmsg,
  vtext,
} from '../validation';

const text = (min: number, max: number) => z.string().trim().min(min, vmsg('minChars', { min })).max(max, vmsg('tooLong', { max }));

export const businessProfileSchema = z
  .object({
    name: text(2, 60),
    legalName: text(2, 120),
    taxId: z.string().trim().min(1, vmsg('required')),
    website: z.string().trim().max(200, vmsg('tooLong', { max: 200 })).refine(isValidWebsite, vmsg('website')),
    brandColor: z.string().regex(HEX_COLOR_REGEX, vmsg('color')),
    supportEmail: z.string().trim().min(1, vmsg('required')).refine(isValidEmail, vmsg('email')),
    supportPhone: z.string().trim().min(1, vmsg('required')).refine(isValidPhone, vmsg('phone')),
    line1: text(3, 120),
    line2: z.string().trim().max(120, vmsg('tooLong', { max: 120 })),
    city: text(2, 60),
    state: text(2, 60),
    postalCode: z.string().trim().min(1, vmsg('required')),
    country: z.string().regex(/^[A-Z]{2}$/, vmsg('country')),
    categories: z.array(z.enum(PARTNER_CATEGORIES)).min(1, vmsg('categories')),
  })
  .superRefine((v, ctx) => {
    if (v.taxId && !isValidTaxId(v.taxId, v.country)) {
      ctx.addIssue({ code: 'custom', path: ['taxId'], message: vtext(v.country === 'IN' ? 'gstin' : 'taxId') });
    }
    if (v.postalCode && !isValidPostalCode(v.postalCode, v.country)) {
      ctx.addIssue({ code: 'custom', path: ['postalCode'], message: vtext(v.country === 'IN' ? 'pin' : 'postalCode') });
    }
  });

export type BusinessProfileValues = z.infer<typeof businessProfileSchema>;

export function profileFromVendor(v: Vendor): BusinessProfileValues {
  return {
    name: v.name,
    legalName: v.legalName,
    taxId: v.taxId,
    website: v.website ?? '',
    brandColor: v.brandColor,
    supportEmail: v.supportEmail,
    supportPhone: v.supportPhone,
    line1: v.address.line1,
    line2: v.address.line2 ?? '',
    city: v.address.city,
    state: v.address.state,
    postalCode: v.address.postalCode,
    country: v.address.country,
    categories: partnerCategories(v),
  };
}

export function toVendorProfileUpdate(v: BusinessProfileValues): VendorProfileUpdate {
  return {
    name: v.name.trim(),
    legalName: v.legalName.trim(),
    taxId: normalizeTaxId(v.taxId),
    website: normalizeWebsite(v.website),
    brandColor: v.brandColor.toUpperCase(),
    supportEmail: v.supportEmail.trim().toLowerCase(),
    supportPhone: v.supportPhone.trim(),
    address: {
      line1: v.line1.trim(),
      line2: v.line2.trim() || undefined,
      city: v.city.trim(),
      state: v.state.trim(),
      postalCode: v.postalCode.trim().toUpperCase(),
      country: v.country,
    },
    categories: PARTNER_CATEGORIES.filter((c) => v.categories.includes(c)),
  };
}

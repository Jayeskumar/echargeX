import { fromMinor, PARTNER_CATEGORIES, toMinor, type PartnerCategory, type PartnerService, type ServiceInput } from '@echargex/shared';
import { z } from 'zod';

import { vmsg, vtext } from '../validation';

export const MAX_PRICE_MAJOR = 10_00_000;
export const MIN_DURATION = 5;
export const MAX_DURATION = 24 * 60;

const text = (min: number, max: number) => z.string().trim().min(min, vmsg('minChars', { min })).max(max, vmsg('tooLong', { max }));

/** Parses a user-typed amount ("1,499.50" / "₹ 999") into major units; NaN when not a number. */
export function parseAmount(raw: string): number {
  const cleaned = raw.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return Number.NaN;
  return Number(cleaned);
}

/**
 * Service form schema. `allowed` = the partner's bookable categories, so a partner can only list
 * services in categories it registered for.
 */
export function makeServiceSchema(allowed: readonly PartnerCategory[]) {
  return z
    .object({
      category: z.enum(PARTNER_CATEGORIES),
      title: text(3, 80),
      description: text(10, 600),
      price: z.string().trim().min(1, vmsg('required')),
      duration: z.string().trim(),
      serviceArea: text(2, 60),
      isPublished: z.boolean(),
    })
    .superRefine((v, ctx) => {
      if (!allowed.includes(v.category)) {
        ctx.addIssue({ code: 'custom', path: ['category'], message: vtext('categoryNotOffered') });
      }
      if (v.price) {
        const n = parseAmount(v.price);
        if (Number.isNaN(n)) ctx.addIssue({ code: 'custom', path: ['price'], message: vtext('price') });
        else if (n <= 0) ctx.addIssue({ code: 'custom', path: ['price'], message: vtext('pricePositive') });
        else if (n > MAX_PRICE_MAJOR) ctx.addIssue({ code: 'custom', path: ['price'], message: vtext('maxValue', { max: MAX_PRICE_MAJOR }) });
      }
      if (v.duration) {
        const d = Number(v.duration);
        if (!Number.isInteger(d) || d < MIN_DURATION || d > MAX_DURATION) {
          ctx.addIssue({ code: 'custom', path: ['duration'], message: vtext('duration', { min: MIN_DURATION, max: MAX_DURATION }) });
        }
      }
    });
}

export type ServiceFormValues = z.infer<ReturnType<typeof makeServiceSchema>>;

export function emptyService(allowed: readonly PartnerCategory[], serviceArea = ''): ServiceFormValues {
  return { category: allowed[0] ?? 'EV_SERVICE', title: '', description: '', price: '', duration: '', serviceArea, isPublished: false };
}

export function serviceToValues(s: PartnerService): ServiceFormValues {
  const major = fromMinor(s.priceMinor);
  return {
    category: s.category,
    title: s.title,
    description: s.description,
    price: major % 1 === 0 ? String(major) : major.toFixed(2),
    duration: s.durationMinutes ? String(s.durationMinutes) : '',
    serviceArea: s.serviceArea,
    isPublished: s.isPublished,
  };
}

/** Validated form → API contract (price in integer minor units). */
export function toServiceInput(v: ServiceFormValues, opts: { canPublish: boolean; keep?: Pick<PartnerService, 'location' | 'photoUrl'> }): ServiceInput {
  return {
    category: v.category,
    title: v.title.trim(),
    description: v.description.trim(),
    priceMinor: toMinor(parseAmount(v.price)),
    durationMinutes: v.duration ? Number(v.duration) : undefined,
    serviceArea: v.serviceArea.trim(),
    location: opts.keep?.location,
    photoUrl: opts.keep?.photoUrl,
    isPublished: opts.canPublish && v.isPublished,
  };
}

import { MAX_TOP_UP_MINOR, MIN_TOP_UP_MINOR, type CurrencyCode } from '@echargex/shared';

import { formatMoney } from '@/components/ui/MoneyText';

/** Preset top-up amounts (minor units): ₹200 / ₹500 / ₹1,000 / ₹2,000. */
export const TOP_UP_PRESETS_MINOR = [200_00, 500_00, 1000_00, 2000_00] as const;

/** Money in MINOR units (paise/cents) → localised string via the design system's `formatMoney` ("₹1,234.50"). */
export function formatMoneyMinor(minor: number, currency: CurrencyCode | string = 'INR'): string {
  if (!Number.isFinite(minor)) return '–';
  return formatMoney(minor, currency);
}

/** Signed amount for ledgers: "+₹500" for credits, "-₹120" for debits. */
export function formatSignedMoneyMinor(minor: number, currency: CurrencyCode | string = 'INR'): string {
  return formatMoney(minor, currency, { sign: 'always' });
}

/** Parse a user-typed major-unit amount ("1,500" / "250.50") into minor units; null when not a number. */
export function parseMajorToMinor(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

export type TopUpAmountError = 'invalid' | 'tooLow' | 'tooHigh';

/** Validates a top-up amount against the contract limits (₹100 – ₹20,000). */
export function validateTopUpMinor(minor: number | null): TopUpAmountError | null {
  if (minor == null || !Number.isFinite(minor) || minor <= 0) return 'invalid';
  if (minor < MIN_TOP_UP_MINOR) return 'tooLow';
  if (minor > MAX_TOP_UP_MINOR) return 'tooHigh';
  return null;
}

/** 1 reward point = 0.10 in wallet credit → 10 minor units. */
export function rewardPointsValueMinor(points: number): number {
  return Math.max(0, Math.round(points)) * 10;
}

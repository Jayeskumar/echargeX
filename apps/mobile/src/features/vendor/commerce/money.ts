import {
  COMMISSION_TAX_PCT,
  computeCommission,
  DEFAULT_COMMISSION_PLANS,
  fromMinor,
  PARTNER_CATEGORIES,
  PARTNER_CATEGORY_META,
  type BookingStatus,
  type CommissionBreakdown,
  type CommissionPlan,
  type CommissionPlanId,
  type DailyMoney,
  type PartnerCategory,
  type Vendor,
} from '@echargex/shared';

import { formatMoney } from '@/components/ui';
import { formatCurrency } from '@/utils/format';

import type { BarDatum } from '../components/BarChart';
import { formatCompact } from '../format';

/** Sample monthly sales used by the "you keep" calculator (₹10,000 in paise). */
export const SAMPLE_SALES_MINOR = 10_000_00;

/** Formats integer minor units (paise) as currency via the design system, e.g. 1_234_50 → "₹1,234.50". */
export function formatMinor(minor: number, currency = 'INR'): string {
  return formatMoney(minor, currency);
}

/** Currency symbol for a code ("INR" → "₹"). */
export function currencySymbol(currency = 'INR'): string {
  return formatCurrency(0, currency).replace(/[\d.,\s]/g, '');
}

/** Compact money for chart axes: 1_25_000_00 → "₹125K" (fixed K/M suffixes keep axes short). */
export function formatMinorCompact(minor: number, currency = 'INR'): string {
  return `${currencySymbol(currency)}${formatCompact(fromMinor(minor))}`;
}

export function formatPct(pct: number): string {
  if (!Number.isFinite(pct)) return '–';
  return `${Math.round(pct * 10) / 10}%`;
}

/** Categories a partner offers (legacy vendors without categories are charging networks). */
export function partnerCategories(vendor: Pick<Vendor, 'categories'> | undefined | null): PartnerCategory[] {
  const cats = vendor?.categories?.filter((c): c is PartnerCategory => (PARTNER_CATEGORIES as readonly string[]).includes(c));
  return cats && cats.length > 0 ? cats : ['CHARGING_NETWORK'];
}

export function bookableCategories(categories: readonly PartnerCategory[]): PartnerCategory[] {
  return categories.filter((c) => PARTNER_CATEGORY_META[c].bookable);
}

export interface PartnerCapabilities {
  categories: PartnerCategory[];
  /** Charging networks manage stations, connectors, issues & reviews. */
  hasStations: boolean;
  /** Any bookable category gets the services catalogue & bookings inbox. */
  hasServices: boolean;
  bookable: PartnerCategory[];
}

export function partnerCapabilities(vendor: Pick<Vendor, 'categories'> | undefined | null): PartnerCapabilities {
  const categories = partnerCategories(vendor);
  const bookable = bookableCategories(categories);
  return { categories, hasStations: categories.includes('CHARGING_NETWORK'), hasServices: bookable.length > 0, bookable };
}

/** Plan for an id, falling back to the defaults (and to STARTER for unknown ids). */
export function planById(id: CommissionPlanId | undefined, plans?: readonly CommissionPlan[]): CommissionPlan {
  const key = id ?? 'STARTER';
  return plans?.find((p) => p.id === key) ?? DEFAULT_COMMISSION_PLANS[key] ?? DEFAULT_COMMISSION_PLANS.STARTER;
}

/** What a partner keeps from `grossMinor` of sales on a plan (optionally with a negotiated rate). */
export function keepOn(grossMinor: number, plan: CommissionPlan, overridePct?: number | null): CommissionBreakdown {
  return computeCommission(grossMinor, plan, overridePct);
}

/** Effective platform share incl. GST on commission, as % of gross (for "all-in" transparency). */
export function allInRatePct(b: CommissionBreakdown): number {
  return b.grossMinor > 0 ? ((b.commissionMinor + b.taxOnCommissionMinor) / b.grossMinor) * 100 : 0;
}

/**
 * Monthly sales above which `upgrade` costs less than `current` (subscription vs. commission).
 * Returns null when the upgrade never pays off.
 */
export function breakEvenMonthlySalesMinor(current: CommissionPlan, upgrade: CommissionPlan): number | null {
  const tax = 1 + COMMISSION_TAX_PCT / 100;
  const rateGap = ((current.ratePct - upgrade.ratePct) / 100) * tax;
  const feeGap = upgrade.monthlyFeeMinor - current.monthlyFeeMinor;
  if (rateGap <= 0) return null;
  if (feeGap <= 0) return 0;
  return Math.ceil(feeGap / rateGap);
}

/** Next cheaper-commission plan, if any. */
export function nextPlan(current: CommissionPlan, plans: readonly CommissionPlan[]): CommissionPlan | undefined {
  return [...plans].filter((p) => p.ratePct < current.ratePct).sort((a, b) => b.ratePct - a.ratePct)[0];
}

const shortDay = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('en-IN', { weekday: 'short' });

const parseDay = (d: string) => new Date(`${d}T00:00:00`);

/**
 * Daily gross/commission → stacked bars. ≤ 10 days are shown per day; longer periods are bucketed
 * (≈ 10 bars) so labels stay legible. The commission rides at the base of each gross bar.
 */
export function toMoneyBars(daily: readonly DailyMoney[], maxBars = 10): BarDatum[] {
  if (daily.length === 0) return [];
  const sorted = [...daily].sort((a, b) => a.date.localeCompare(b.date));
  const size = sorted.length <= maxBars ? 1 : Math.ceil(sorted.length / maxBars);
  const bars: BarDatum[] = [];
  for (let i = 0; i < sorted.length; i += size) {
    const chunk = sorted.slice(i, i + size);
    const first = chunk[0]!;
    const last = chunk[chunk.length - 1]!;
    const gross = chunk.reduce((s, d) => s + d.grossMinor, 0);
    const commission = chunk.reduce((s, d) => s + d.commissionMinor, 0);
    const start = parseDay(first.date);
    const label = size === 1 ? (sorted.length <= 7 ? weekday.format(start) : String(start.getDate())) : shortDay.format(start).split(' ')[0]!;
    const longLabel = size === 1 ? shortDay.format(start) : `${shortDay.format(start)} – ${shortDay.format(parseDay(last.date))}`;
    bars.push({ label, longLabel, value: fromMinor(gross), stack: fromMinor(commission) });
  }
  return bars;
}

export type BookingAction = 'start' | 'complete' | 'cancel';

/** Partner actions allowed for a booking status (mirrors the API state machine). */
export function bookingActions(status: BookingStatus): BookingAction[] {
  switch (status) {
    case 'CONFIRMED':
      return ['start', 'cancel'];
    case 'IN_PROGRESS':
      return ['complete', 'cancel'];
    default:
      return [];
  }
}

export const BOOKING_ACTION_TARGET: Record<BookingAction, 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'> = {
  start: 'IN_PROGRESS',
  complete: 'COMPLETED',
  cancel: 'CANCELLED',
};

export const BOOKING_STATUS_TONE: Record<BookingStatus, 'info' | 'warning' | 'success' | 'neutral'> = {
  CONFIRMED: 'info',
  IN_PROGRESS: 'warning',
  COMPLETED: 'success',
  CANCELLED: 'neutral',
};

const dayTime = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dayMonth = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const dayOnly = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dayTime.format(d);
}

/** Day and month only (e.g. "29 Dec"), for compact tiles where the year is implied. */
export function formatDayMonth(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dayMonth.format(d);
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dayOnly.format(d);
}

/** Monthly saving (minor units, may be negative) of moving `monthlyGrossMinor` of sales to `upgrade`. */
export function upgradeSavingsMinor(monthlyGrossMinor: number, current: CommissionPlan, upgrade: CommissionPlan, currentOverridePct?: number | null): number {
  const now = computeCommission(monthlyGrossMinor, current, currentOverridePct);
  const next = computeCommission(monthlyGrossMinor, upgrade);
  const feeGap = upgrade.monthlyFeeMinor - current.monthlyFeeMinor;
  return now.commissionMinor + now.taxOnCommissionMinor - (next.commissionMinor + next.taxOnCommissionMinor) - feeGap;
}

/** Scales a period total to a 30-day month. */
export function toMonthly(totalMinor: number, periodDays: number): number {
  return periodDays > 0 ? Math.round((totalMinor * 30) / periodDays) : 0;
}

/**
 * Pure money aggregations shared by the demo backend, the API seed and tests: weekly payouts,
 * partner earnings and platform revenue, all derived from `LedgerEntry` rows (integer minor units).
 */
import {
  DEFAULT_COMMISSION_PLANS,
  effectiveCommissionRate,
  PARTNER_CATEGORIES,
  type CommissionPlan,
  type DailyMoney,
  type LedgerEntry,
  type PartnerCategory,
  type Payout,
  type PlatformRevenue,
  type VendorEarnings,
} from '../commerce';
import type { Vendor } from '../domain';
import { hashString, mulberry32, uuidV4 } from '../ids';

export const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;
/** Payouts for a Monday–Sunday (UTC) period are paid on the following Tuesday at 10:00 UTC. */
export const PAYOUT_DELAY_MS = DAY_MS + 10 * 3_600_000;

/** Commission plan of a partner (STARTER when absent). */
export function planOf(vendor: Pick<Vendor, 'commissionPlan'>): CommissionPlan {
  return DEFAULT_COMMISSION_PLANS[vendor.commissionPlan ?? 'STARTER'];
}

/** Partner categories (['CHARGING_NETWORK'] when absent). */
export function categoriesOf(vendor: Pick<Vendor, 'categories'>): PartnerCategory[] {
  return vendor.categories && vendor.categories.length > 0 ? vendor.categories : ['CHARGING_NETWORK'];
}

/** Monday 00:00 UTC of the week containing `ms`. */
export function weekStartUtc(ms: number): number {
  const d = new Date(ms);
  const dayStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const weekday = (d.getUTCDay() + 6) % 7; // Monday = 0
  return dayStart - weekday * DAY_MS;
}

const dateKey = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Daily gross/commission for the last `days` days (oldest first, today last). */
export function dailySeries(entries: readonly LedgerEntry[], days: number, nowMs: number): DailyMoney[] {
  const n = Math.max(1, Math.floor(days));
  const todayStart = Date.parse(`${dateKey(nowMs)}T00:00:00.000Z`);
  const out: DailyMoney[] = [];
  const index = new Map<string, DailyMoney>();
  for (let i = n - 1; i >= 0; i--) {
    const row: DailyMoney = { date: dateKey(todayStart - i * DAY_MS), grossMinor: 0, commissionMinor: 0 };
    out.push(row);
    index.set(row.date, row);
  }
  for (const e of entries) {
    const row = index.get(e.occurredAt.slice(0, 10));
    if (!row) continue;
    row.grossMinor += e.grossMinor;
    row.commissionMinor += e.commissionMinor;
  }
  return out;
}

/** Ledger entries in the last `days` days (inclusive of today's partial day). */
export function entriesInPeriod(entries: readonly LedgerEntry[], days: number, nowMs: number): LedgerEntry[] {
  const todayStart = Date.parse(`${dateKey(nowMs)}T00:00:00.000Z`);
  const from = todayStart - (Math.max(1, Math.floor(days)) - 1) * DAY_MS;
  return entries.filter((e) => {
    const t = Date.parse(e.occurredAt);
    return t >= from && t <= nowMs;
  });
}

/** Deterministic payout id / bank reference for (vendor, period). */
export function payoutId(vendorId: string, periodFromMs: number): string {
  return uuidV4(mulberry32(hashString(`payout:${vendorId}:${periodFromMs}`)));
}

function utrFor(vendorId: string, periodFromMs: number): string {
  const rand = mulberry32(hashString(`utr:${vendorId}:${periodFromMs}`));
  let digits = '';
  for (let i = 0; i < 12; i++) digits += String(Math.floor(rand() * 10));
  return `UTR${digits}`;
}

/**
 * Weekly payouts derived from the ledger: one per partner per Monday–Sunday (UTC) week with a
 * positive net. A week is PAID once its payout time (following Tuesday 10:00 UTC) has passed,
 * otherwise SCHEDULED (the current week, and last week until Tuesday). Newest first.
 */
export function buildPayouts(entries: readonly LedgerEntry[], nowMs: number): Payout[] {
  const groups = new Map<string, { vendorId: string; from: number; net: number; currency: LedgerEntry['currency'] }>();
  const currentWeek = weekStartUtc(nowMs);
  for (const e of entries) {
    const t = Date.parse(e.occurredAt);
    if (t > nowMs) continue;
    const from = weekStartUtc(t);
    const key = `${e.vendorId}|${from}`;
    const g = groups.get(key) ?? { vendorId: e.vendorId, from, net: 0, currency: e.currency };
    g.net += e.netMinor;
    groups.set(key, g);
  }
  const payouts: Payout[] = [];
  for (const g of groups.values()) {
    const to = g.from + WEEK_MS;
    const payAt = to + PAYOUT_DELAY_MS;
    const amountMinor = Math.max(0, g.net);
    const paid = payAt <= nowMs;
    if (amountMinor === 0) continue;
    const payout: Payout = {
      id: payoutId(g.vendorId, g.from),
      vendorId: g.vendorId,
      amountMinor,
      currency: g.currency,
      status: paid ? 'PAID' : 'SCHEDULED',
      periodFrom: new Date(g.from).toISOString(),
      periodTo: new Date(to).toISOString(),
    };
    if (paid) {
      payout.paidAt = new Date(payAt).toISOString();
      payout.reference = utrFor(g.vendorId, g.from);
    }
    payouts.push(payout);
  }
  return payouts.sort((a, b) => b.periodFrom.localeCompare(a.periodFrom) || a.vendorId.localeCompare(b.vendorId));
}

/** Next payout time (ISO) for a partner as of `nowMs`. */
export function nextPayoutDate(nowMs: number): string {
  const currentWeek = weekStartUtc(nowMs);
  const lastWeekPayAt = currentWeek + PAYOUT_DELAY_MS; // previous period is paid this Tuesday
  return new Date(lastWeekPayAt > nowMs ? lastWeekPayAt : currentWeek + WEEK_MS + PAYOUT_DELAY_MS).toISOString();
}

const sum = (rows: readonly LedgerEntry[], f: (e: LedgerEntry) => number): number => rows.reduce((n, e) => n + f(e), 0);

/** Partner earnings over the last `days` days. `entries`/`payouts` may contain other partners (filtered). */
export function computeVendorEarnings(
  vendor: Pick<Vendor, 'id' | 'commissionPlan' | 'commissionRateOverridePct'>,
  entries: readonly LedgerEntry[],
  payouts: readonly Payout[],
  days: number,
  nowMs: number,
  recentLimit = 20,
): VendorEarnings {
  const plan = planOf(vendor);
  const own = entries.filter((e) => e.vendorId === vendor.id);
  const period = entriesInPeriod(own, days, nowMs);
  const periodDays = Math.max(1, Math.floor(days));
  const from = Date.parse(`${dateKey(nowMs)}T00:00:00.000Z`) - (periodDays - 1) * DAY_MS;
  const ownPayouts = payouts.filter((p) => p.vendorId === vendor.id);
  return {
    vendorId: vendor.id,
    currency: own[0]?.currency ?? plan.currency,
    plan,
    effectiveRatePct: effectiveCommissionRate(plan, vendor.commissionRateOverridePct),
    periodDays,
    grossMinor: sum(period, (e) => e.grossMinor),
    commissionMinor: sum(period, (e) => e.commissionMinor),
    taxOnCommissionMinor: sum(period, (e) => e.taxOnCommissionMinor),
    netMinor: sum(period, (e) => e.netMinor),
    pendingPayoutMinor: ownPayouts.filter((p) => p.status === 'SCHEDULED').reduce((n, p) => n + p.amountMinor, 0),
    paidOutMinor: ownPayouts
      .filter((p) => p.status === 'PAID' && p.paidAt && Date.parse(p.paidAt) >= from)
      .reduce((n, p) => n + p.amountMinor, 0),
    transactions: period.filter((e) => e.kind !== 'REFUND').length,
    nextPayoutDate: nextPayoutDate(nowMs),
    daily: dailySeries(period, periodDays, nowMs),
    recent: own
      .filter((e) => Date.parse(e.occurredAt) <= nowMs)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, recentLimit),
  };
}

/** Monthly subscription revenue pro-rated over the period (approved partners on paid plans). */
export function subscriptionRevenueMinor(vendors: readonly Vendor[], days: number, nowMs: number): number {
  const periodDays = Math.max(1, Math.floor(days));
  let total = 0;
  for (const v of vendors) {
    if (v.status !== 'APPROVED') continue;
    const fee = planOf(v).monthlyFeeMinor;
    if (fee <= 0) continue;
    const ageDays = Math.max(0, (nowMs - Date.parse(v.createdAt)) / DAY_MS);
    total += Math.round((fee * Math.min(periodDays, ageDays)) / 30);
  }
  return total;
}

/** Platform revenue over the last `days` days. */
export function computePlatformRevenue(
  vendors: readonly Vendor[],
  entries: readonly LedgerEntry[],
  payouts: readonly Payout[],
  days: number,
  nowMs: number,
  topN = 5,
): PlatformRevenue {
  const periodDays = Math.max(1, Math.floor(days));
  const period = entriesInPeriod(entries, periodDays, nowMs);
  const gmvMinor = sum(period, (e) => e.grossMinor);
  const commissionMinor = sum(period, (e) => e.commissionMinor);
  const partnersByCategory = Object.fromEntries(PARTNER_CATEGORIES.map((c) => [c, 0])) as Record<PartnerCategory, number>;
  for (const v of vendors) {
    if (v.status !== 'APPROVED') continue;
    for (const c of categoriesOf(v)) partnersByCategory[c] += 1;
  }
  const byVendor = new Map<string, { gmvMinor: number; commissionMinor: number }>();
  for (const e of period) {
    const row = byVendor.get(e.vendorId) ?? { gmvMinor: 0, commissionMinor: 0 };
    row.gmvMinor += e.grossMinor;
    row.commissionMinor += e.commissionMinor;
    byVendor.set(e.vendorId, row);
  }
  const vendorsById = new Map(vendors.map((v) => [v.id, v]));
  const topPartners = [...byVendor.entries()]
    .map(([vendorId, row]) => {
      const v = vendorsById.get(vendorId);
      return { vendorId, name: v?.name ?? 'Unknown partner', category: v ? categoriesOf(v)[0]! : ('CHARGING_NETWORK' as const), ...row };
    })
    .sort((a, b) => b.gmvMinor - a.gmvMinor || a.vendorId.localeCompare(b.vendorId))
    .slice(0, topN);
  return {
    currency: entries[0]?.currency ?? 'INR',
    periodDays,
    gmvMinor,
    commissionMinor,
    taxOnCommissionMinor: sum(period, (e) => e.taxOnCommissionMinor),
    subscriptionMinor: subscriptionRevenueMinor(vendors, periodDays, nowMs),
    payoutsDueMinor: payouts.filter((p) => p.status === 'SCHEDULED').reduce((n, p) => n + p.amountMinor, 0),
    transactions: period.filter((e) => e.kind !== 'REFUND').length,
    takeRatePct: gmvMinor > 0 ? Math.round((commissionMinor / gmvMinor) * 10_000) / 100 : 0,
    partnersByCategory,
    daily: dailySeries(period, periodDays, nowMs),
    topPartners,
  };
}

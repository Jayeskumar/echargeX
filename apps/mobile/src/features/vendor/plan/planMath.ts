import {
  canChangePlanSelfServe,
  COMMISSION_PLAN_IDS,
  COMMISSION_TAX_PCT,
  computeCommission,
  DEFAULT_COMMISSION_PLANS,
  PLAN_CHANGE_COOLDOWN_DAYS,
  type CommissionPlan,
  type CommissionPlanId,
  type ISODateString,
  type PlanChangeBlock,
  type Vendor,
  type VendorStatus,
} from '@echargex/shared';

import { getPlanChangeBlock, isApiError } from '@/api/errors';

import { toMonthly } from '../commerce/money';

/** Monthly sales used to compare plans when a partner has no sales yet (₹1,00,000 in paise). */
export const EXAMPLE_MONTHLY_SALES_MINOR = 1_00_000_00;

/** The three plans in display order (cheapest subscription first); API values win over the defaults. */
export function resolvePlans(apiPlans?: readonly CommissionPlan[] | null): CommissionPlan[] {
  return COMMISSION_PLAN_IDS.map((id) => apiPlans?.find((p) => p.id === id) ?? DEFAULT_COMMISSION_PLANS[id]);
}

export interface PlanOutcome {
  plan: CommissionPlan;
  /** Rate the partner would pay (the negotiated rate for their current plan, list rate otherwise). */
  ratePct: number;
  commissionMinor: number;
  taxOnCommissionMinor: number;
  monthlyFeeMinor: number;
  /** commission + GST on commission + monthly fee. */
  totalFeesMinor: number;
  /** What the partner keeps in a month: gross − commission − GST − monthly fee (negative at tiny volumes). */
  keptMinor: number;
  /** keptMinor minus what they keep on their current plan (0 for the current plan). */
  deltaVsCurrentMinor: number;
  isCurrent: boolean;
  isBest: boolean;
}

export interface PlanComparison {
  /** ACTUAL = the partner's own last-30-day sales; EXAMPLE = no sales yet, ₹1 lakh/month used instead. */
  basis: 'ACTUAL' | 'EXAMPLE';
  monthlyGrossMinor: number;
  monthlyTransactions: number;
  outcomes: PlanOutcome[];
  best: PlanOutcome;
  current: PlanOutcome;
}

/** One plan's monthly economics on `grossMinor` of sales (fixed per-order fees use `transactions`). */
export function planOutcome(grossMinor: number, plan: CommissionPlan, opts: { transactions?: number; overridePct?: number | null } = {}) {
  const pct = computeCommission(grossMinor, { ...plan, fixedFeeMinor: 0 }, opts.overridePct);
  const fixed = plan.fixedFeeMinor * Math.max(0, Math.round(opts.transactions ?? 0));
  const commissionMinor = Math.min(pct.grossMinor, pct.commissionMinor + fixed);
  const taxOnCommissionMinor = Math.round((commissionMinor * COMMISSION_TAX_PCT) / 100);
  const totalFeesMinor = commissionMinor + taxOnCommissionMinor + plan.monthlyFeeMinor;
  return {
    ratePct: pct.ratePct,
    commissionMinor,
    taxOnCommissionMinor,
    monthlyFeeMinor: plan.monthlyFeeMinor,
    totalFeesMinor,
    keptMinor: pct.grossMinor - totalFeesMinor,
  };
}

export interface ComparePlansInput {
  plans: readonly CommissionPlan[];
  currentPlanId: CommissionPlanId | undefined;
  /** Negotiated rate on the current plan (switching plans drops it). */
  overridePct?: number | null;
  /** Gross sales over `periodDays` (scaled to a 30-day month). */
  grossMinor: number;
  periodDays?: number;
  transactions?: number;
}

/**
 * Compares what a partner keeps on every plan for their monthly volume. The best plan keeps the most;
 * ties go to the current plan, then to the smaller subscription (less to lose in a slow month).
 */
export function comparePlans({ plans, currentPlanId, overridePct, grossMinor, periodDays = 30, transactions = 0 }: ComparePlansInput): PlanComparison {
  const list = plans.length > 0 ? [...plans] : resolvePlans();
  const currentId = currentPlanId ?? 'STARTER';
  const monthlyActual = toMonthly(Math.max(0, grossMinor), periodDays);
  const basis: PlanComparison['basis'] = monthlyActual > 0 ? 'ACTUAL' : 'EXAMPLE';
  const monthlyGrossMinor = basis === 'ACTUAL' ? monthlyActual : EXAMPLE_MONTHLY_SALES_MINOR;
  const monthlyTransactions = basis === 'ACTUAL' ? toMonthly(transactions, periodDays) : 0;

  const raw = list.map((plan) => {
    const isCurrent = plan.id === currentId;
    return { plan, isCurrent, ...planOutcome(monthlyGrossMinor, plan, { transactions: monthlyTransactions, overridePct: isCurrent ? overridePct : null }) };
  });
  // Partners on a plan the list doesn't know (shouldn't happen) are compared against Starter.
  const currentRaw = raw.find((o) => o.isCurrent) ?? raw.find((o) => o.plan.id === 'STARTER') ?? raw[0]!;
  const bestRaw = [...raw].sort(
    (a, b) => b.keptMinor - a.keptMinor || Number(b.isCurrent) - Number(a.isCurrent) || a.monthlyFeeMinor - b.monthlyFeeMinor,
  )[0]!;
  const outcomes: PlanOutcome[] = raw.map((o) => ({ ...o, deltaVsCurrentMinor: o.keptMinor - currentRaw.keptMinor, isBest: o === bestRaw }));
  const at = raw.indexOf(bestRaw);
  return { basis, monthlyGrossMinor, monthlyTransactions, outcomes, best: outcomes[at]!, current: outcomes[raw.indexOf(currentRaw)]! };
}

// ---------------------------------------------------------------------------------------------
// Self-serve eligibility (mirrors the server; checked before calling it)
// ---------------------------------------------------------------------------------------------

export type PlanChangeLock =
  | { reason: 'NEGOTIATED_RATE'; ratePct: number }
  | { reason: 'COOLDOWN'; availableAt: ISODateString }
  /** REJECTED / SUSPENDED partners: the API answers FORBIDDEN. */
  | { reason: 'INACTIVE'; status: VendorStatus };

type PlanVendor = Pick<Vendor, 'status' | 'commissionPlan' | 'commissionRateOverridePct' | 'commissionPlanChangedAt'>;

/** Why the partner can't switch to any other plan right now (null = free to switch). */
export function planChangeLock(vendor: PlanVendor, now: Date = new Date()): PlanChangeLock | null {
  if (vendor.status === 'REJECTED' || vendor.status === 'SUSPENDED') return { reason: 'INACTIVE', status: vendor.status };
  const current = vendor.commissionPlan ?? 'STARTER';
  const other = COMMISSION_PLAN_IDS.find((id) => id !== current) ?? 'STARTER';
  const check = canChangePlanSelfServe(vendor, other, now);
  if (check.ok) return null;
  if (check.reason === 'NEGOTIATED_RATE') return { reason: 'NEGOTIATED_RATE', ratePct: vendor.commissionRateOverridePct ?? 0 };
  if (check.reason === 'COOLDOWN') return { reason: 'COOLDOWN', availableAt: check.availableAt ?? cooldownEnd(now).toISOString() };
  return null;
}

/** When a change made at `from` unlocks the next one. */
export function cooldownEnd(from: Date): Date {
  return new Date(from.getTime() + PLAN_CHANGE_COOLDOWN_DAYS * 86_400_000);
}

export interface PlanConflict {
  reason?: PlanChangeBlock;
  availableAt?: ISODateString;
  message: string;
}

/**
 * Reads a 409 CONFLICT from PUT /vendor/commission-plan: the block reason and unlock date travel in
 * the problem-details extensions (`ApiError.details`). Both are optional so a server that sends
 * neither still gets a friendly message. Returns null for any other error.
 */
export function parsePlanConflict(error: unknown): PlanConflict | null {
  if (!isApiError(error) || error.code !== 'CONFLICT') return null;
  const out: PlanConflict = { message: error.message };
  const block = getPlanChangeBlock(error);
  if (block) {
    out.reason = block.reason;
    if (block.availableAt) out.availableAt = block.availableAt;
    return out;
  }
  // No reason but an unlock date: that can only be the cooldown.
  const { availableAt } = error.details;
  if (typeof availableAt === 'string' && Number.isFinite(Date.parse(availableAt))) {
    out.reason = 'COOLDOWN';
    out.availableAt = availableAt;
  }
  return out;
}

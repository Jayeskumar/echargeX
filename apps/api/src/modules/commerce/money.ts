/**
 * Pure commerce maths shared by the services and the unit tests. Everything delegates to the
 * functions in `@echargex/shared` (commerce.ts) so the API and the mobile demo backend agree to the paisa.
 */
import {
  DEFAULT_COMMISSION_PLANS,
  REWARD_POINTS_PER_100,
  computeCommission,
  computeSessionCost,
  effectiveCommissionRate,
  simulateEnergyKwh,
  type CommissionBreakdown,
  type CommissionPlan,
  type CommissionPlanId,
  type CostBreakdown,
  type LedgerEntry,
  type Tariff,
} from '@echargex/shared';

export const DAY_MS = 86_400_000;
/** A driver may cancel a booking for a full refund until this long before the scheduled time. */
export const BOOKING_REFUND_WINDOW_MS = 2 * 60 * 60 * 1000;
/** Bookings must be at least 30 minutes and at most 90 days ahead. */
export const BOOKING_MIN_LEAD_MS = 30 * 60_000;
export const BOOKING_MAX_AHEAD_MS = 90 * DAY_MS;

export interface CommissionTerms {
  commissionPlan: CommissionPlanId;
  commissionRateOverridePct: number | null;
}

export const planOf = (id: CommissionPlanId): CommissionPlan => DEFAULT_COMMISSION_PLANS[id];

export const effectiveRateFor = (terms: CommissionTerms): number =>
  effectiveCommissionRate(planOf(terms.commissionPlan), terms.commissionRateOverridePct);

/** Commission split for one paid transaction of a partner. */
export const commissionFor = (terms: CommissionTerms, grossMinor: number): CommissionBreakdown =>
  computeCommission(grossMinor, planOf(terms.commissionPlan), terms.commissionRateOverridePct);

/** Reward points earned for a payment (REWARD_POINTS_PER_100 per full 100 major units). */
export const rewardPointsFor = (amountMinor: number): number =>
  Math.floor(Math.max(0, amountMinor) / 100_00) * REWARD_POINTS_PER_100;

export const isRefundable = (scheduledAt: Date, now: Date): boolean =>
  scheduledAt.getTime() - now.getTime() > BOOKING_REFUND_WINDOW_MS;

export interface SessionMeter {
  startedAt: Date | null;
  maxPowerKw: number;
  batteryKwh: number | null;
  tariff: Tariff;
  reservedMinutes: number;
}

export interface MeterReading {
  energyKwh: number;
  durationMinutes: number;
  socGainedPct?: number;
  cost: CostBreakdown;
}

/** Energy cap when the driver has no primary vehicle with a known battery size. */
export const DEFAULT_SESSION_CAP_KWH = 60;

/**
 * Live meter of a CHARGING session at `now` — identical to the mobile demo backend:
 *  - energy = simulateEnergyKwh(power, wall-clock minutes × speedup), capped at 90% of the primary
 *    vehicle's battery (60 kWh without one) and at what the wallet balance can still pay for
 *    (prepaid: the reservation fee was already charged at reserve time);
 *  - durationMinutes = wall-clock minutes, one decimal.
 */
export function readMeter(s: SessionMeter, now: Date, speedup: number, balanceMinor: number): MeterReading {
  const minutes = s.startedAt ? Math.max(0, (now.getTime() - s.startedAt.getTime()) / 60_000) : 0;
  const battery = s.batteryKwh && s.batteryKwh > 0 ? s.batteryKwh : undefined;
  const capKwh = battery ? battery * 0.9 : DEFAULT_SESSION_CAP_KWH;
  let energyKwh = Math.min(capKwh, simulateEnergyKwh(s.maxPowerKw, minutes * Math.max(1, speedup)));
  const durationMinutes = Math.round(minutes * 10) / 10;
  const fixed = computeSessionCost(s.tariff, 0, durationMinutes, {});
  const fixedMinor = fixed.timeMinor + fixed.sessionFeeMinor + fixed.idleMinor;
  if (s.tariff.pricePerKwh > 0) {
    const affordable = Math.max(0, (balanceMinor - fixedMinor) / (s.tariff.pricePerKwh * 100));
    energyKwh = Math.min(energyKwh, Math.floor(affordable * 100) / 100);
  }
  energyKwh = Math.round(energyKwh * 100) / 100;
  return {
    energyKwh,
    durationMinutes,
    ...(battery ? { socGainedPct: Math.min(100, Math.round((energyKwh / battery) * 100)) } : {}),
    cost: computeSessionCost(s.tariff, energyKwh, durationMinutes, { reservedMinutes: s.reservedMinutes }),
  };
}

/** What the wallet pays at stop: the reservation fee was already charged when reserving. */
export const payableAtStop = (cost: CostBreakdown): number => Math.max(0, cost.totalMinor - cost.reservationFeeMinor);

/** Cost of a reservation that never started charging (fee only). */
export const reservationOnlyCost = (tariff: Tariff, reservedMinutes: number): CostBreakdown =>
  computeSessionCost(tariff, 0, 0, { reservedMinutes });

/** UTC midnight starting a `days`-long window that ends today (inclusive) — as shared `entriesInPeriod`. */
export function periodStart(days: number, now: Date): Date {
  const d = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(d - (Math.max(1, Math.floor(days)) - 1) * DAY_MS);
}

export const takeRatePct = (commissionMinor: number, gmvMinor: number): number =>
  gmvMinor > 0 ? Math.round((commissionMinor / gmvMinor) * 10_000) / 100 : 0;

/**
 * A ledger aggregate (per vendor per UTC day or week) shaped as a `LedgerEntry`, so the shared
 * aggregation functions (`computeVendorEarnings`, `computePlatformRevenue`, `buildPayouts`), which are
 * additive over entries, can run on SQL GROUP BY results instead of every ledger row.
 */
export const aggregateEntry = (
  vendorId: string,
  occurredAt: string,
  currency: string,
  m: { grossMinor?: number; commissionMinor?: number; taxOnCommissionMinor?: number; netMinor?: number },
): LedgerEntry => ({
  id: `${vendorId}:${occurredAt}`,
  vendorId,
  kind: 'CHARGING',
  referenceId: vendorId,
  description: 'aggregate',
  grossMinor: m.grossMinor ?? 0,
  commissionMinor: m.commissionMinor ?? 0,
  taxOnCommissionMinor: m.taxOnCommissionMinor ?? 0,
  netMinor: m.netMinor ?? 0,
  currency,
  occurredAt,
});

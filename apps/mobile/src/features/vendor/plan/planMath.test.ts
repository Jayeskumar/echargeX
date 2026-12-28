import { DEFAULT_COMMISSION_PLANS, type CommissionPlan } from '@echargex/shared';

import { ApiError } from '@/api/errors';

import { comparePlans, cooldownEnd, EXAMPLE_MONTHLY_SALES_MINOR, parsePlanConflict, planChangeLock, planOutcome, resolvePlans } from './planMath';

const { STARTER, GROWTH, ENTERPRISE } = DEFAULT_COMMISSION_PLANS;
const plans = [STARTER, GROWTH, ENTERPRISE];
const kept = (c: ReturnType<typeof comparePlans>) => Object.fromEntries(c.outcomes.map((o) => [o.plan.id, o.keptMinor]));

describe('plan comparison maths', () => {
  it('resolves plans in display order, falling back to the shared defaults', () => {
    expect(resolvePlans().map((p) => p.id)).toEqual(['STARTER', 'GROWTH', 'ENTERPRISE']);
    const custom: CommissionPlan = { ...GROWTH, ratePct: 6.5 };
    expect(resolvePlans([ENTERPRISE, custom]).map((p) => p.ratePct)).toEqual([10, 6.5, 5]);
  });

  it('keeps gross − commission − 18% GST on commission − monthly fee', () => {
    // ₹3,00,000/month on Growth: 7% = ₹21,000, GST ₹3,780, fee ₹4,999.
    expect(planOutcome(3_00_000_00, GROWTH)).toEqual({
      ratePct: 7,
      commissionMinor: 21_000_00,
      taxOnCommissionMinor: 3_780_00,
      monthlyFeeMinor: 4_999_00,
      totalFeesMinor: 29_779_00,
      keptMinor: 2_70_221_00,
    });
    // Fixed per-order fees scale with the number of transactions.
    expect(planOutcome(10_000_00, { ...STARTER, fixedFeeMinor: 5_00 }, { transactions: 100 }).commissionMinor).toBe(1_000_00 + 500_00);
    // A subscription bigger than the commission saved can make a plan cost more than the sales.
    expect(planOutcome(10_000_00, ENTERPRISE).keptMinor).toBeLessThan(0);
  });

  it('picks the plan that keeps the most for the partner’s actual volume', () => {
    const c = comparePlans({ plans, currentPlanId: 'STARTER', grossMinor: 3_00_000_00, periodDays: 30, transactions: 120 });
    expect(c.basis).toBe('ACTUAL');
    expect(c.monthlyGrossMinor).toBe(3_00_000_00);
    expect(c.monthlyTransactions).toBe(120);
    expect(kept(c)).toEqual({ STARTER: 2_64_600_00, GROWTH: 2_70_221_00, ENTERPRISE: 2_57_301_00 });
    expect(c.best.plan.id).toBe('GROWTH');
    expect(c.current.plan.id).toBe('STARTER');
    expect(c.outcomes.map((o) => o.deltaVsCurrentMinor)).toEqual([0, 5_621_00, -7_299_00]);
    expect(c.outcomes.filter((o) => o.isBest)).toHaveLength(1);
  });

  it('recommends Enterprise for big networks and scales shorter periods to a month', () => {
    const c = comparePlans({ plans, currentPlanId: 'GROWTH', grossMinor: 2_33_333_33, periodDays: 7 });
    expect(c.monthlyGrossMinor).toBe(9_99_999_99);
    expect(c.best.plan.id).toBe('ENTERPRISE');
    expect(comparePlans({ plans, currentPlanId: 'GROWTH', grossMinor: 10_00_000_00 }).best.keptMinor).toBe(9_16_001_00);
  });

  it('falls back to a ₹1 lakh/month example when there are no sales', () => {
    const c = comparePlans({ plans, currentPlanId: 'GROWTH', grossMinor: 0, transactions: 0 });
    expect(c.basis).toBe('EXAMPLE');
    expect(c.monthlyGrossMinor).toBe(EXAMPLE_MONTHLY_SALES_MINOR);
    expect(kept(c)).toEqual({ STARTER: 88_200_00, GROWTH: 86_741_00, ENTERPRISE: 69_101_00 });
    expect(c.best.plan.id).toBe('STARTER');
    expect(c.current.plan.id).toBe('GROWTH');
  });

  it('applies a negotiated rate to the current plan only', () => {
    const c = comparePlans({ plans, currentPlanId: 'ENTERPRISE', overridePct: 4.5, grossMinor: 10_00_000_00 });
    const ent = c.outcomes.find((o) => o.plan.id === 'ENTERPRISE')!;
    expect(ent).toMatchObject({ ratePct: 4.5, commissionMinor: 45_000_00, taxOnCommissionMinor: 8_100_00, keptMinor: 9_21_901_00, isCurrent: true, isBest: true });
    expect(c.outcomes.find((o) => o.plan.id === 'GROWTH')!.ratePct).toBe(7);
  });

  it('breaks ties in favour of the current plan, then the smaller subscription', () => {
    const twin: CommissionPlan = { ...STARTER, id: 'GROWTH', name: 'Twin' };
    expect(comparePlans({ plans: [STARTER, twin], currentPlanId: 'GROWTH', grossMinor: 50_000_00 }).best.plan.name).toBe('Twin');
    // On the ₹1 lakh example, 0.1% less commission (+GST) saves exactly ₹118 — the same as this fee.
    const pricier: CommissionPlan = { ...STARTER, id: 'GROWTH', monthlyFeeMinor: 118_00, ratePct: 9.9 };
    const c = comparePlans({ plans: [pricier, STARTER], currentPlanId: 'ENTERPRISE', grossMinor: 0 });
    expect(c.outcomes[0]!.keptMinor).toBe(c.outcomes[1]!.keptMinor);
    expect(c.best.plan.id).toBe('STARTER');
  });
});

describe('plan change eligibility', () => {
  const now = new Date('2026-12-28T10:00:00Z');
  const base = { status: 'APPROVED' as const, commissionPlan: 'GROWTH' as const, commissionRateOverridePct: null };

  it('allows a switch when nothing blocks it', () => {
    expect(planChangeLock(base, now)).toBeNull();
    expect(planChangeLock({ ...base, status: 'PENDING', commissionPlanChangedAt: '2026-11-01T10:00:00Z' }, now)).toBeNull();
  });

  it('locks negotiated rates (even 0%) and inactive partners', () => {
    expect(planChangeLock({ ...base, commissionRateOverridePct: 4.5 }, now)).toEqual({ reason: 'NEGOTIATED_RATE', ratePct: 4.5 });
    expect(planChangeLock({ ...base, commissionRateOverridePct: 0 }, now)).toEqual({ reason: 'NEGOTIATED_RATE', ratePct: 0 });
    expect(planChangeLock({ ...base, status: 'SUSPENDED' }, now)).toEqual({ reason: 'INACTIVE', status: 'SUSPENDED' });
    expect(planChangeLock({ ...base, status: 'REJECTED' }, now)).toEqual({ reason: 'INACTIVE', status: 'REJECTED' });
  });

  it('enforces the 30-day cooldown', () => {
    const lock = planChangeLock({ ...base, commissionPlanChangedAt: '2026-12-18T10:00:00.000Z' }, now);
    expect(lock).toEqual({ reason: 'COOLDOWN', availableAt: '2027-01-17T10:00:00.000Z' });
    expect(cooldownEnd(new Date('2026-12-18T10:00:00.000Z')).toISOString()).toBe('2027-01-17T10:00:00.000Z');
  });

  it('reads the reason and unlock date from a 409 CONFLICT', () => {
    const cooldown = new ApiError('CONFLICT', 'Plan changed recently', { status: 409, details: { reason: 'COOLDOWN', availableAt: '2027-01-17T10:00:00.000Z' } });
    expect(parsePlanConflict(cooldown)).toEqual({ reason: 'COOLDOWN', availableAt: '2027-01-17T10:00:00.000Z', message: 'Plan changed recently' });
    const negotiated = new ApiError('CONFLICT', 'Negotiated', { status: 409, details: { reason: 'NEGOTIATED_RATE' } });
    expect(parsePlanConflict(negotiated)).toEqual({ reason: 'NEGOTIATED_RATE', message: 'Negotiated' });
    const dateOnly = new ApiError('CONFLICT', 'Later', { details: { availableAt: '2027-01-17T10:00:00.000Z' } });
    expect(parsePlanConflict(dateOnly)?.reason).toBe('COOLDOWN');
    expect(parsePlanConflict(new ApiError('CONFLICT', 'Bare'))).toEqual({ message: 'Bare' });
    expect(parsePlanConflict(new ApiError('CONFLICT', 'Odd', { details: { reason: 'NOPE', availableAt: 'not a date' } }))).toEqual({ message: 'Odd' });
    expect(parsePlanConflict(new ApiError('FORBIDDEN', 'No'))).toBeNull();
    expect(parsePlanConflict(new Error('boom'))).toBeNull();
  });
});

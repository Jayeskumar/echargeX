import { DEFAULT_COMMISSION_PLANS } from '@echargex/shared';

import {
  allInRatePct,
  bookingActions,
  breakEvenMonthlySalesMinor,
  formatMinor,
  keepOn,
  nextPlan,
  partnerCapabilities,
  planById,
  toMoneyBars,
  toMonthly,
  upgradeSavingsMinor,
} from './money';
import { toggleCategory } from './components/CategoryGrid';

const { STARTER, GROWTH, ENTERPRISE } = DEFAULT_COMMISSION_PLANS;
const plans = [STARTER, GROWTH, ENTERPRISE];

describe('partner money helpers', () => {
  it('formats minor units as rupees', () => {
    expect(formatMinor(10_000_00)).toBe('₹10,000');
    expect(formatMinor(1_234_50)).toBe('₹1,234.50');
    expect(formatMinor(Number.NaN)).toBe('₹0');
  });

  it('computes what a partner keeps (commission + 18% GST on commission)', () => {
    const b = keepOn(10_000_00, STARTER);
    expect(b).toMatchObject({ commissionMinor: 1_000_00, taxOnCommissionMinor: 180_00, netMinor: 8_820_00, ratePct: 10 });
    expect(keepOn(10_000_00, STARTER, 6).netMinor).toBe(9_292_00);
    expect(allInRatePct(b)).toBeCloseTo(11.8);
  });

  it('derives portal capabilities from categories (legacy vendors are charging networks)', () => {
    expect(partnerCapabilities({})).toMatchObject({ hasStations: true, hasServices: false, categories: ['CHARGING_NETWORK'] });
    expect(partnerCapabilities({ categories: [] }).categories).toEqual(['CHARGING_NETWORK']);
    expect(partnerCapabilities({ categories: ['EV_SERVICE', 'INSURANCE'] })).toMatchObject({ hasStations: false, hasServices: true, bookable: ['EV_SERVICE', 'INSURANCE'] });
    expect(toggleCategory(['EV_RENTAL'], 'CHARGING_NETWORK')).toEqual(['CHARGING_NETWORK', 'EV_RENTAL']);
    expect(toggleCategory(['CHARGING_NETWORK', 'EV_RENTAL'], 'CHARGING_NETWORK')).toEqual(['EV_RENTAL']);
  });

  it('finds plans and the upgrade economics', () => {
    expect(planById(undefined).id).toBe('STARTER');
    expect(planById('GROWTH', plans)).toBe(GROWTH);
    expect(nextPlan(STARTER, plans)?.id).toBe('GROWTH');
    expect(nextPlan(ENTERPRISE, plans)).toBeUndefined();
    // ₹4,999 fee / (3% × 1.18) ≈ ₹1,41,215 of monthly sales.
    expect(breakEvenMonthlySalesMinor(STARTER, GROWTH)).toBe(1_41_214_69);
    expect(breakEvenMonthlySalesMinor(GROWTH, STARTER)).toBeNull();
    expect(upgradeSavingsMinor(10_00_000_00, STARTER, GROWTH)).toBe(35_400_00 - 4_999_00);
    expect(upgradeSavingsMinor(10_000_00, STARTER, GROWTH)).toBeLessThan(0);
    expect(toMonthly(7_000_00, 7)).toBe(30_000_00);
  });

  it('turns daily money into stacked bars, bucketing long periods', () => {
    const daily = Array.from({ length: 30 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, grossMinor: 100_00, commissionMinor: 10_00 }));
    const week = toMoneyBars(daily.slice(0, 7));
    expect(week).toHaveLength(7);
    expect(week[0]).toMatchObject({ value: 100, stack: 10 });
    const month = toMoneyBars(daily);
    expect(month).toHaveLength(10);
    expect(month[0]).toMatchObject({ value: 300, stack: 30 });
    expect(month[0]!.longLabel).toContain('–');
    expect(toMoneyBars([])).toEqual([]);
  });

  it('exposes only valid booking transitions', () => {
    expect(bookingActions('CONFIRMED')).toEqual(['start', 'cancel']);
    expect(bookingActions('IN_PROGRESS')).toEqual(['complete', 'cancel']);
    expect(bookingActions('COMPLETED')).toEqual([]);
    expect(bookingActions('CANCELLED')).toEqual([]);
  });
});

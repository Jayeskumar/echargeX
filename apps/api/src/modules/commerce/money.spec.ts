import {
  DEFAULT_COMMISSION_PLANS,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  buildPayouts,
  computeCommission,
  computePlatformRevenue,
  computeSessionCost,
  computeVendorEarnings,
  simulateEnergyKwh,
  weekStartUtc,
  type LedgerEntry,
  type Vendor,
} from '@echargex/shared';
import {
  DEFAULT_SESSION_CAP_KWH,
  aggregateEntry,
  commissionFor,
  effectiveRateFor,
  isRefundable,
  payableAtStop,
  periodStart,
  readMeter,
  reservationOnlyCost,
  rewardPointsFor,
  takeRatePct,
} from './money';

const tariff = { currency: 'INR', pricePerKwh: 18, sessionFee: 10 };
const RICH = 1_000_000_00;
const at = (iso: string) => new Date(iso);

describe('commerce money maths', () => {
  it('uses the plan rate unless an override is set', () => {
    expect(effectiveRateFor({ commissionPlan: 'STARTER', commissionRateOverridePct: null })).toBe(10);
    expect(effectiveRateFor({ commissionPlan: 'GROWTH', commissionRateOverridePct: null })).toBe(7);
    expect(effectiveRateFor({ commissionPlan: 'GROWTH', commissionRateOverridePct: 4.5 })).toBe(4.5);
  });

  it('splits gross into commission, GST on commission and partner net (integers, sums back)', () => {
    const b = commissionFor({ commissionPlan: 'STARTER', commissionRateOverridePct: null }, 1_234_56);
    expect(b).toEqual(computeCommission(1_234_56, DEFAULT_COMMISSION_PLANS.STARTER));
    expect(b.commissionMinor).toBe(12_346);
    expect(b.taxOnCommissionMinor).toBe(2_222);
    expect(b.commissionMinor + b.taxOnCommissionMinor + b.netMinor).toBe(b.grossMinor);
    for (const v of [b.commissionMinor, b.taxOnCommissionMinor, b.netMinor]) expect(Number.isInteger(v)).toBe(true);
  });

  describe('session meter (mirrors the mobile demo backend)', () => {
    const base = { maxPowerKw: 60, batteryKwh: null, tariff, reservedMinutes: 10 };

    it('applies the demo speed-up to energy but reports wall-clock duration (1 decimal)', () => {
      const r = readMeter({ ...base, startedAt: at('2026-12-25T10:00:00Z') }, at('2026-12-25T10:05:03Z'), 12, RICH);
      expect(r.durationMinutes).toBe(5.1);
      expect(r.energyKwh).toBe(simulateEnergyKwh(60, (303 / 60) * 12));
      expect(r.cost).toEqual(computeSessionCost(tariff, r.energyKwh, 5.1, { reservedMinutes: 10 }));
      expect(r.cost.reservationFeeMinor).toBe(10 * RESERVATION_FEE_PER_MINUTE_MINOR);
      expect(payableAtStop(r.cost)).toBe(r.cost.totalMinor - r.cost.reservationFeeMinor);
      expect(r.socGainedPct).toBeUndefined();
    });

    it('caps energy at 90% of the battery, or 60 kWh without a vehicle', () => {
      const long = { startedAt: new Date(0) };
      const withCar = readMeter({ ...base, ...long, maxPowerKw: 150, batteryKwh: 40 }, new Date(7_200_000), 1, RICH);
      expect(withCar.energyKwh).toBe(36);
      expect(withCar.socGainedPct).toBe(90);
      const noCar = readMeter({ ...base, ...long, maxPowerKw: 150 }, new Date(7_200_000), 1, RICH);
      expect(noCar.energyKwh).toBe(DEFAULT_SESSION_CAP_KWH);
    });

    it('caps energy at what the wallet can still pay (prepaid)', () => {
      const r = readMeter({ ...base, startedAt: new Date(0) }, new Date(3_600_000), 1, 300_00);
      // fixed part = session fee ₹10 → (300 − 10) / 18 = 16.11 kWh
      expect(r.energyKwh).toBe(16.11);
      expect(payableAtStop(r.cost)).toBeLessThanOrEqual(300_00);
      expect(readMeter({ ...base, startedAt: new Date(0) }, new Date(3_600_000), 1, 0).energyKwh).toBe(0);
    });

    it('charges only the reservation fee for a reservation that never started', () => {
      const c = reservationOnlyCost(tariff, 15);
      expect(c.totalMinor).toBe(15 * RESERVATION_FEE_PER_MINUTE_MINOR);
      expect(payableAtStop(c)).toBe(0);
    });
  });

  it('awards reward points per full 100 spent', () => {
    expect(rewardPointsFor(99_99)).toBe(0);
    expect(rewardPointsFor(100_00)).toBe(1);
    expect(rewardPointsFor(650_50)).toBe(6);
    expect(rewardPointsFor(-100_00)).toBe(0);
  });

  it('refunds bookings cancelled more than 2 hours ahead only', () => {
    const now = at('2026-12-25T10:00:00Z');
    expect(isRefundable(at('2026-12-25T12:00:01Z'), now)).toBe(true);
    expect(isRefundable(at('2026-12-25T12:00:00Z'), now)).toBe(false);
  });

  it('computes the period start and take rate', () => {
    expect(periodStart(7, at('2026-12-25T18:30:00Z')).toISOString()).toBe('2026-12-19T00:00:00.000Z');
    expect(takeRatePct(10_00, 100_00)).toBe(10);
    expect(takeRatePct(0, 0)).toBe(0);
  });

  describe('SQL aggregates fed to the shared aggregations equal the raw ledger', () => {
    const now = Date.parse('2026-12-25T18:30:00Z');
    const vendorsList = ['v1', 'v2'].map(
      (id, i) =>
        ({
          id,
          name: id,
          status: 'APPROVED',
          commissionPlan: i ? 'GROWTH' : 'STARTER',
          commissionRateOverridePct: null,
          categories: i ? ['EV_SERVICE'] : ['CHARGING_NETWORK'],
          createdAt: '2026-01-01T00:00:00.000Z',
        }) as unknown as Vendor,
    );
    const ledger: LedgerEntry[] = Array.from({ length: 300 }, (_, i) => {
      const gross = ((i * 7919) % 2000_00) + 100_00;
      const b = computeCommission(gross, DEFAULT_COMMISSION_PLANS.STARTER);
      const sign = i % 17 === 0 ? -1 : 1;
      return {
        id: `e${i}`,
        vendorId: i % 3 ? 'v1' : 'v2',
        kind: sign < 0 ? 'REFUND' : 'CHARGING',
        referenceId: `r${i}`,
        description: '',
        grossMinor: sign * b.grossMinor,
        commissionMinor: sign * b.commissionMinor,
        taxOnCommissionMinor: sign * b.taxOnCommissionMinor,
        netMinor: sign * b.netMinor,
        currency: 'INR',
        occurredAt: new Date(now - i * 4.3 * 3_600_000).toISOString(),
      };
    });
    const group = (key: (e: LedgerEntry) => string, at: (k: string) => string, rows: LedgerEntry[]) => {
      const m = new Map<string, LedgerEntry>();
      for (const e of rows) {
        const k = `${e.vendorId}|${key(e)}`;
        const g = m.get(k) ?? aggregateEntry(e.vendorId, at(key(e)), e.currency, {});
        g.grossMinor += e.grossMinor;
        g.commissionMinor += e.commissionMinor;
        g.taxOnCommissionMinor += e.taxOnCommissionMinor;
        g.netMinor += e.netMinor;
        m.set(k, g);
      }
      return [...m.values()];
    };
    const days = 30;
    const from = periodStart(days, new Date(now)).getTime();
    const inPeriod = ledger.filter((e) => Date.parse(e.occurredAt) >= from);
    const daily = group(
      (e) => e.occurredAt.slice(0, 10),
      (d) => `${d}T00:00:00.000Z`,
      inPeriod,
    );
    const weekly = group(
      (e) => String(weekStartUtc(Date.parse(e.occurredAt))),
      (ms) => new Date(Number(ms)).toISOString(),
      ledger,
    );

    it('builds identical payouts from weekly aggregates', () => {
      expect(buildPayouts(weekly, now)).toEqual(buildPayouts(ledger, now));
    });

    it('computes identical vendor earnings and platform revenue (except transactions/recent, read separately)', () => {
      const payouts = buildPayouts(ledger, now);
      for (const v of vendorsList) {
        const raw = computeVendorEarnings(v, ledger, payouts, days, now);
        const agg = computeVendorEarnings(v, daily, buildPayouts(weekly, now), days, now);
        expect({ ...agg, transactions: raw.transactions, recent: raw.recent }).toEqual(raw);
      }
      const raw = computePlatformRevenue(vendorsList, ledger, payouts, days, now);
      const agg = computePlatformRevenue(vendorsList, daily, buildPayouts(weekly, now), days, now);
      expect({ ...agg, transactions: raw.transactions }).toEqual(raw);
    });
  });
});

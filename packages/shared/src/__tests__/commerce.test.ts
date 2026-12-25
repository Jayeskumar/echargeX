/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  COMMISSION_TAX_PCT,
  computeCommission,
  computeSessionCost,
  CONSUMER_TAX_PCT,
  DEFAULT_COMMISSION_PLANS,
  effectiveCommissionRate,
  MAX_TOP_UP_MINOR,
  MIN_TOP_UP_MINOR,
  PARTNER_CATEGORIES,
  simulateEnergyKwh,
} from '../commerce';
import {
  buildPayouts,
  computePlatformRevenue,
  computeVendorEarnings,
  createSeedDataset,
  DEMO_DRIVER_BALANCE_MINOR,
  generateStationsAround,
  planOf,
  weekStartUtc,
} from '../seed';

const NOW = new Date('2026-12-21T06:00:00.000Z');
const NOW_MS = NOW.getTime();

describe('commission maths', () => {
  it('applies the plan rate, fixed fee and GST on commission', () => {
    const b = computeCommission(1_000_00, DEFAULT_COMMISSION_PLANS.STARTER);
    assert.deepEqual(b, { grossMinor: 1_000_00, ratePct: 10, commissionMinor: 100_00, taxOnCommissionMinor: 18_00, netMinor: 882_00 });
    const g = computeCommission(333_33, DEFAULT_COMMISSION_PLANS.GROWTH);
    assert.equal(g.commissionMinor, Math.round((333_33 * 7) / 100));
    assert.equal(g.taxOnCommissionMinor, Math.round((g.commissionMinor * COMMISSION_TAX_PCT) / 100));
    assert.equal(g.netMinor, g.grossMinor - g.commissionMinor - g.taxOnCommissionMinor);
  });

  it('lets a valid override win over the plan rate', () => {
    assert.equal(effectiveCommissionRate(DEFAULT_COMMISSION_PLANS.ENTERPRISE, 4.5), 4.5);
    assert.equal(effectiveCommissionRate(DEFAULT_COMMISSION_PLANS.ENTERPRISE, null), 5);
    assert.equal(effectiveCommissionRate(DEFAULT_COMMISSION_PLANS.ENTERPRISE, 150), 5);
    assert.equal(computeCommission(10_000_00, DEFAULT_COMMISSION_PLANS.ENTERPRISE, 4).commissionMinor, 400_00);
  });

  it('handles zero / negative gross and never exceeds gross', () => {
    assert.equal(computeCommission(0, DEFAULT_COMMISSION_PLANS.STARTER).commissionMinor, 0);
    assert.equal(computeCommission(-50, DEFAULT_COMMISSION_PLANS.STARTER).grossMinor, 0);
    const plan = { ...DEFAULT_COMMISSION_PLANS.STARTER, fixedFeeMinor: 5_00 };
    assert.equal(computeCommission(3_00, plan).commissionMinor, 3_00);
  });

  it('prices sessions with GST included and reservation fees', () => {
    const c = computeSessionCost({ currency: 'INR', pricePerKwh: 18, sessionFee: 10 }, 10, 30, { reservedMinutes: 5 });
    assert.equal(c.energyMinor, 180_00);
    assert.equal(c.sessionFeeMinor, 10_00);
    assert.equal(c.reservationFeeMinor, 10_00);
    assert.equal(c.totalMinor, 200_00);
    assert.equal(c.taxMinor, Math.round(200_00 - 200_00 / (1 + CONSUMER_TAX_PCT / 100)));
    assert.equal(simulateEnergyKwh(60, 60), 51);
  });
});

describe('commerce seed dataset', () => {
  const data = createSeedDataset({ seed: 42, now: NOW });
  const vendorsById = new Map(data.vendors.map((v) => [v.id, v]));

  it('is deterministic', () => {
    const again = createSeedDataset({ seed: 42, now: NOW });
    assert.deepEqual(again.ledger, data.ledger);
    assert.deepEqual(again.payouts, data.payouts);
    assert.deepEqual(again.walletTransactions, data.walletTransactions);
    assert.notEqual(createSeedDataset({ seed: 7, now: NOW }).services[0]!.id, data.services[0]!.id);
  });

  it('assigns categories and plans to every vendor', () => {
    const voltaro = data.vendors[0]!;
    assert.equal(voltaro.name, 'Voltaro Energy');
    assert.equal(voltaro.commissionPlan, 'GROWTH');
    for (const v of data.vendors) {
      assert.ok(v.categories && v.categories.length > 0, v.name);
      assert.ok(v.commissionPlan, v.name);
    }
    const plans = new Set(data.vendors.slice(0, 10).map((v) => v.commissionPlan));
    assert.deepEqual([...plans].sort(), ['ENTERPRISE', 'GROWTH', 'STARTER']);
    for (const c of PARTNER_CATEGORIES) assert.ok(data.vendors.some((v) => v.categories?.includes(c)), c);
    const partners = data.vendors.slice(10);
    assert.equal(partners.length, 12);
    assert.equal(partners.filter((v) => v.status === 'PENDING').length, 1);
  });

  it('has 2–6 services per partner, published only for approved partners', () => {
    for (const v of data.vendors.slice(10)) {
      const own = data.services.filter((s) => s.vendorId === v.id);
      assert.ok(own.length >= 2 && own.length <= 6, `${v.name}: ${own.length}`);
      assert.equal(v.serviceCount, own.filter((s) => s.isPublished).length);
      for (const s of own) {
        assert.equal(s.isPublished, v.status === 'APPROVED');
        assert.ok(v.categories?.includes(s.category));
        assert.ok(Number.isInteger(s.priceMinor) && s.priceMinor > 0);
        assert.ok(s.location && s.location.lat > 8 && s.location.lat < 30);
        assert.equal(s.vendorName, v.name);
      }
    }
    assert.equal(new Set(data.services.map((s) => s.id)).size, data.services.length);
    assert.ok(new Set(data.services.map((s) => s.serviceArea)).size >= 9);
  });

  it('demo service partner owns an EV_SERVICE brand', () => {
    const u = data.users.find((x) => x.email === 'service.partner@echargex.demo')!;
    assert.equal(u.role, 'VENDOR_ADMIN');
    const v = vendorsById.get(u.vendorId!)!;
    assert.ok(v.categories?.includes('EV_SERVICE'));
    assert.equal(v.status, 'APPROVED');
    assert.ok(data.bookings.some((b) => b.vendorId === v.id && b.status === 'CONFIRMED'));
  });

  it('ledger rows satisfy net = gross - commission - tax and match the vendor plan', () => {
    assert.ok(data.ledger.length > 500);
    for (const e of data.ledger) {
      assert.equal(e.netMinor, e.grossMinor - e.commissionMinor - e.taxOnCommissionMinor, e.id);
      const v = vendorsById.get(e.vendorId)!;
      const expected = computeCommission(Math.abs(e.grossMinor), planOf(v), v.commissionRateOverridePct);
      const sign = e.kind === 'REFUND' ? -1 : 1;
      assert.equal(e.commissionMinor, sign * expected.commissionMinor);
      assert.ok(Date.parse(e.occurredAt) <= NOW_MS);
    }
    assert.equal(new Set(data.ledger.map((e) => e.id)).size, data.ledger.length);
  });

  it('sessions are completed, priced with computeSessionCost and reference real stations', () => {
    const stations = new Map(data.stations.map((s) => [s.id, s]));
    for (const s of data.sessions) {
      assert.equal(s.status, 'COMPLETED');
      const st = stations.get(s.stationId)!;
      const c = st.connectors.find((x) => x.id === s.connectorId)!;
      assert.ok(c, 'connector exists');
      assert.deepEqual(s.cost, computeSessionCost(c.tariff, s.energyKwh, s.durationMinutes, { reservedMinutes: s.reservedMinutes }));
      const charged = data.ledger.filter((e) => e.referenceId === s.id).reduce((n, e) => n + e.grossMinor, 0);
      assert.equal(charged, s.cost.totalMinor);
    }
    const days = new Set(data.sessions.map((s) => s.startedAt!.slice(0, 10)));
    assert.ok(days.size >= 55, `days=${days.size}`);
  });

  it('wallet transactions replay to the wallet balances; demo driver has ₹1,500', () => {
    const byUser = new Map<string, number>();
    const chronological = data.walletTransactions.slice().reverse();
    for (const t of chronological) {
      const next = (byUser.get(t.userId) ?? 0) + t.amountMinor;
      assert.equal(t.balanceAfterMinor, next);
      assert.ok(next >= 0);
      byUser.set(t.userId, next);
      if (t.type === 'TOP_UP') assert.ok(t.amountMinor >= MIN_TOP_UP_MINOR && t.amountMinor <= MAX_TOP_UP_MINOR, String(t.amountMinor));
    }
    for (const w of data.wallets) assert.equal(w.balanceMinor, byUser.get(w.userId) ?? 0);
    const driver = data.users.find((u) => u.email === 'driver@echargex.demo')!;
    const wallet = data.wallets.find((w) => w.userId === driver.id)!;
    assert.equal(wallet.balanceMinor, DEMO_DRIVER_BALANCE_MINOR);
    assert.ok(wallet.rewardPoints > 0);
    assert.ok(data.sessions.some((s) => s.userId === driver.id));
    const userIds = new Set([...data.users, ...data.customers].map((u) => u.id));
    for (const s of data.sessions) assert.ok(userIds.has(s.userId));
    for (const b of data.bookings) assert.ok(userIds.has(b.userId));
  });

  it('cancelled bookings are refunded in wallet and ledger', () => {
    const cancelled = data.bookings.filter((b) => b.status === 'CANCELLED');
    assert.ok(cancelled.length > 0);
    for (const b of cancelled) {
      assert.equal(b.paymentStatus, 'REFUNDED');
      assert.equal(data.ledger.filter((e) => e.referenceId === b.id).reduce((n, e) => n + e.grossMinor, 0), 0);
      assert.equal(data.walletTransactions.filter((t) => t.reference?.id === b.id).reduce((n, t) => n + t.amountMinor, 0), 0);
    }
  });

  it('weekly payouts sum the ledger: PAID for past weeks, SCHEDULED for the current week', () => {
    assert.deepEqual(buildPayouts(data.ledger, NOW_MS), data.payouts);
    const currentWeek = weekStartUtc(NOW_MS);
    for (const p of data.payouts) {
      const from = Date.parse(p.periodFrom);
      const net = data.ledger
        .filter((e) => e.vendorId === p.vendorId && weekStartUtc(Date.parse(e.occurredAt)) === from)
        .reduce((n, e) => n + e.netMinor, 0);
      assert.equal(p.amountMinor, Math.max(0, net));
      if (from === currentWeek) assert.equal(p.status, 'SCHEDULED');
      if (p.status === 'PAID') {
        assert.ok(Date.parse(p.paidAt!) <= NOW_MS);
        assert.match(p.reference!, /^UTR\d{12}$/);
      }
    }
    assert.ok(data.payouts.some((p) => p.status === 'PAID'));
    assert.ok(data.payouts.some((p) => p.status === 'SCHEDULED'));
  });

  it('aggregates vendor earnings and platform revenue consistently', () => {
    const voltaro = data.vendors[0]!;
    const e = computeVendorEarnings(voltaro, data.ledger, data.payouts, 30, NOW_MS);
    assert.equal(e.daily.length, 30);
    assert.equal(e.daily.reduce((n, d) => n + d.grossMinor, 0), e.grossMinor);
    assert.equal(e.netMinor, e.grossMinor - e.commissionMinor - e.taxOnCommissionMinor);
    assert.ok(e.grossMinor > 0 && e.transactions > 20);
    assert.equal(e.effectiveRatePct, 7);
    assert.ok(e.pendingPayoutMinor > 0 && e.paidOutMinor > 0);
    const r = computePlatformRevenue(data.vendors, data.ledger, data.payouts, 30, NOW_MS);
    assert.equal(r.daily.reduce((n, d) => n + d.commissionMinor, 0), r.commissionMinor);
    assert.ok(r.gmvMinor > r.commissionMinor && r.commissionMinor > 0);
    assert.ok(r.takeRatePct > 3 && r.takeRatePct < 11, String(r.takeRatePct));
    assert.ok(r.subscriptionMinor > 0);
    assert.equal(r.partnersByCategory.CHARGING_NETWORK, 9);
    assert.equal(r.topPartners.length, 5);
    assert.equal(r.payoutsDueMinor, data.payouts.filter((p) => p.status === 'SCHEDULED').reduce((n, p) => n + p.amountMinor, 0));
  });

  it('only charging networks get generated stations', () => {
    const stations = generateStationsAround({ lat: 12.97, lng: 77.59 }, 40, 3, data.vendors, NOW);
    for (const s of stations) assert.ok(vendorsById.get(s.vendorId)!.categories?.includes('CHARGING_NETWORK'));
  });
});

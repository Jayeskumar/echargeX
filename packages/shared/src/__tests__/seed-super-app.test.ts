/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  bankNameForIfsc,
  IFSC_PATTERN,
  reviewAuthorName,
  SERVICE_REVIEW_COMMENT_MAX,
  validatePayoutAccountInput,
  type ServiceBooking,
} from '../commerce';
import { createSeedDataset, DEMO_UNREVIEWED_RECENT, ratingFromServices, SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT } from '../seed';

const NOW = new Date('2026-12-21T06:00:00.000Z');
const NOW_MS = NOW.getTime();
const HOUR_MS = 3_600_000;
const ms = (iso: string | undefined): number => {
  assert.ok(iso, 'timestamp expected');
  return Date.parse(iso);
};

describe('seed — service reviews', () => {
  const data = createSeedDataset({ seed: 42, now: NOW });
  const bookingsById = new Map(data.bookings.map((b) => [b.id, b]));
  const completed = data.bookings.filter((b) => b.status === 'COMPLETED');

  it('is deterministic and changes with the seed', () => {
    const again = createSeedDataset({ seed: 42, now: NOW });
    assert.deepEqual(again.serviceReviews, data.serviceReviews);
    assert.deepEqual(again.bookings, data.bookings);
    const other = createSeedDataset({ seed: 7, now: NOW });
    assert.notDeepEqual(other.serviceReviews.map((r) => r.id), data.serviceReviews.map((r) => r.id));
  });

  it('reviews roughly 45% of completed bookings, each embedded in its booking', () => {
    const share = data.serviceReviews.length / completed.length;
    assert.ok(share > 0.35 && share < 0.55, `share=${share}`);
    assert.equal(new Set(data.serviceReviews.map((r) => r.id)).size, data.serviceReviews.length);
    assert.equal(new Set(data.serviceReviews.map((r) => r.bookingId)).size, data.serviceReviews.length);
    assert.equal(data.bookings.filter((b) => b.review).length, data.serviceReviews.length);
    for (const r of data.serviceReviews) {
      const b = bookingsById.get(r.bookingId);
      assert.ok(b, 'review of an unknown booking');
      assert.equal(b.status, 'COMPLETED');
      assert.deepEqual(b.review, r);
      assert.equal(r.serviceId, b.serviceId);
      assert.equal(r.vendorId, b.vendorId);
      assert.equal(r.authorName, reviewAuthorName(b.userName));
      assert.ok(ms(r.createdAt) > ms(b.completedAt) && ms(r.createdAt) <= NOW_MS, 'review after completion');
      assert.ok(ms(b.updatedAt) >= ms(r.createdAt), 'booking.updatedAt covers the review');
    }
    for (const b of data.bookings) if (b.status !== 'COMPLETED') assert.equal(b.review, undefined);
  });

  it('has whole-star ratings skewed to 4–5 and short, trimmed comments (some without)', () => {
    const stars = data.serviceReviews.map((r) => r.rating);
    assert.ok(stars.every((s) => Number.isInteger(s) && s >= 1 && s <= 5));
    const high = stars.filter((s) => s >= 4).length / stars.length;
    assert.ok(high >= 0.75 && high < 1, `4–5 share=${high}`);
    assert.ok(stars.some((s) => s === 2 || s === 3));
    const comments = data.serviceReviews.map((r) => r.comment);
    assert.ok(comments.some((c) => c === undefined), 'some reviews have no comment');
    assert.ok(comments.filter(Boolean).length > stars.length / 2);
    assert.ok(new Set(comments.filter(Boolean)).size >= 25, 'comments are varied');
    for (const c of comments) if (c !== undefined) assert.ok(c.length > 0 && c === c.trim() && c.length <= SERVICE_REVIEW_COMMENT_MAX);
  });

  it('lists reviews newest first, for published services of approved partners', () => {
    const sorted = [...data.serviceReviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    assert.deepEqual(data.serviceReviews.map((r) => r.createdAt), sorted.map((r) => r.createdAt));
    const approved = new Set(data.vendors.filter((v) => v.status === 'APPROVED').map((v) => v.id));
    for (const r of data.serviceReviews) {
      const s = data.services.find((x) => x.id === r.serviceId);
      assert.ok(s?.isPublished && approved.has(s.vendorId));
    }
  });

  it('service rating counts cover the seeded reviews; partner ratings aggregate their services', () => {
    for (const s of data.services) {
      const n = data.serviceReviews.filter((r) => r.serviceId === s.id).length;
      assert.ok(s.rating.count >= n, `${s.title}: count ${s.rating.count} < ${n} reviews`);
      assert.ok(s.rating.average >= 0 && s.rating.average <= 5);
      if (s.rating.count > 0) assert.ok(s.rating.average >= 1);
    }
    const partners = data.vendors.filter((v) => !v.categories?.includes('CHARGING_NETWORK'));
    for (const v of partners) assert.deepEqual(v.rating, ratingFromServices(data.services.filter((s) => s.vendorId === v.id)));
  });

  it('leaves the demo driver completed bookings to rate (newest first) and at least one rated', () => {
    const driver = data.users.find((u) => u.email === 'driver@echargex.demo');
    assert.ok(driver);
    const own = completed.filter((b) => b.userId === driver.id).sort((a, b) => ms(b.completedAt) - ms(a.completedAt));
    assert.ok(own.filter((b) => !b.review).length >= 2);
    assert.ok(own.some((b) => b.review));
    assert.ok(own.slice(0, DEMO_UNREVIEWED_RECENT).every((b) => !b.review), 'newest completed bookings are unrated');
    assert.ok(own.some((b) => b.review?.comment), 'a demo review with a comment');
    for (const b of own) if (b.review) assert.equal(b.review.authorName, 'Aarav S.');
  });
});

describe('seed — booking timelines', () => {
  const data = createSeedDataset({ seed: 42, now: NOW });
  const refunds = new Map(data.walletTransactions.filter((t) => t.type === 'REFUND').map((t) => [t.reference?.id, t.amountMinor]));
  const none = (b: ServiceBooking, keys: (keyof ServiceBooking)[]) => keys.forEach((k) => assert.equal(b[k], undefined, `${b.status} booking has ${k}`));

  it('matches every status and slot time', () => {
    for (const b of data.bookings) {
      const created = ms(b.createdAt);
      const updated = ms(b.updatedAt);
      assert.ok(created <= updated && updated <= NOW_MS);
      if (b.status === 'CONFIRMED') {
        none(b, ['startedAt', 'completedAt', 'cancelledAt', 'cancelledBy', 'refundedMinor', 'review']);
        assert.equal(b.paymentStatus, 'PAID');
        assert.ok(ms(b.scheduledAt) > NOW_MS);
      } else if (b.status === 'COMPLETED') {
        none(b, ['cancelledAt', 'cancelledBy', 'refundedMinor']);
        const started = ms(b.startedAt);
        const done = ms(b.completedAt);
        assert.ok(started >= ms(b.scheduledAt) && started >= created, 'started at or after the slot');
        assert.ok(done > started && done <= updated && done < NOW_MS, 'completed after starting, in the past');
        assert.equal(b.paymentStatus, 'PAID');
      } else if (b.status === 'CANCELLED') {
        none(b, ['startedAt', 'completedAt', 'review']);
        const cancelled = ms(b.cancelledAt);
        assert.equal(cancelled, updated);
        assert.ok(cancelled > created && cancelled <= ms(b.scheduledAt) - 2 * HOUR_MS, 'cancelled well before the slot');
        assert.ok(b.cancelledBy === 'DRIVER' || b.cancelledBy === 'PARTNER');
        assert.equal(b.paymentStatus, 'REFUNDED');
        assert.equal(b.refundedMinor, b.amountMinor);
        assert.equal(refunds.get(b.id), b.refundedMinor, 'refund reached the wallet');
      } else {
        assert.fail(`unexpected seeded status ${b.status}`);
      }
    }
    const cancelledBy = new Set(data.bookings.filter((b) => b.status === 'CANCELLED').map((b) => b.cancelledBy));
    assert.deepEqual([...cancelledBy].sort(), ['DRIVER', 'PARTNER']);
  });
});

describe('seed — payout accounts', () => {
  const data = createSeedDataset({ seed: 42, now: NOW });
  const vendorById = new Map(data.vendors.map((v) => [v.id, v]));
  const accountFor = (email: string) => {
    const user = data.users.find((u) => u.email === email);
    return data.payoutAccounts.find((a) => a.vendorId === user?.vendorId);
  };

  it('is deterministic', () => {
    assert.deepEqual(createSeedDataset({ seed: 42, now: NOW }).payoutAccounts, data.payoutAccounts);
  });

  it('gives most approved partners one verified account; pending and two small STARTER brands have none', () => {
    const approved = data.vendors.filter((v) => v.status === 'APPROVED');
    assert.equal(new Set(data.payoutAccounts.map((a) => a.vendorId)).size, data.payoutAccounts.length);
    assert.equal(data.payoutAccounts.length, approved.length - 2);
    for (const a of data.payoutAccounts) {
      assert.equal(vendorById.get(a.vendorId)?.status, 'APPROVED');
      assert.equal(a.status, 'VERIFIED');
      assert.ok(ms(a.updatedAt) < NOW_MS);
    }
    const without = approved.filter((v) => !data.payoutAccounts.some((a) => a.vendorId === v.id));
    assert.deepEqual(without.map((v) => v.name).sort(), ['Coilworks EV', 'Torqline Garage']);
    assert.ok(without.every((v) => v.commissionPlan === 'STARTER'));
    assert.equal(SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT.length, 2);
  });

  it('demo partners: Voltaro is paid to HDFC, MotoMend to UPI', () => {
    const voltaro = accountFor('vendor@echargex.demo');
    assert.equal(voltaro?.method, 'BANK_ACCOUNT');
    assert.match(voltaro?.ifsc ?? '', /^HDFC0/);
    assert.equal(voltaro?.bankName, 'HDFC Bank');
    const motomend = accountFor('service.partner@echargex.demo');
    assert.equal(motomend?.method, 'UPI');
    assert.match(motomend?.upiIdMasked ?? '', /^[a-z0-9.]{2}\*{4}@[a-z]+$/);
    assert.equal(accountFor('pending.vendor@echargex.demo'), undefined);
  });

  it('stores only masked details — never a full account number or UPI id', () => {
    const allowed = new Set(['vendorId', 'method', 'accountHolderName', 'bankAccountLast4', 'ifsc', 'bankName', 'upiIdMasked', 'status', 'updatedAt']);
    for (const a of data.payoutAccounts) {
      for (const key of Object.keys(a)) assert.ok(allowed.has(key), `unexpected field ${key}`);
      assert.equal(a.accountHolderName, vendorById.get(a.vendorId)?.legalName);
      if (a.method === 'BANK_ACCOUNT') {
        assert.match(a.bankAccountLast4 ?? '', /^\d{4}$/);
        assert.match(a.ifsc ?? '', IFSC_PATTERN);
        assert.equal(a.bankName, bankNameForIfsc(a.ifsc ?? ''));
        assert.equal(a.upiIdMasked, undefined);
        // A complete input with these details would still pass validation (sanity of the format).
        assert.deepEqual(validatePayoutAccountInput({ method: a.method, accountHolderName: a.accountHolderName, accountNumber: `00000${a.bankAccountLast4}`, ifsc: a.ifsc }), { ok: true });
      } else {
        assert.match(a.upiIdMasked ?? '', /^.{0,2}\*{4}@[a-zA-Z][a-zA-Z0-9]+$/);
        assert.equal(a.bankAccountLast4, undefined);
        assert.equal(a.ifsc, undefined);
      }
      const { ifsc: _ifsc, updatedAt: _u, vendorId: _v, ...rest } = a;
      assert.doesNotMatch(JSON.stringify(rest), /\d{5,}/, 'no long digit runs outside the IFSC');
    }
    const json = JSON.stringify(data);
    assert.ok(!/payouts@(okicici|ybl)/.test(json), 'full UPI ids never leave the seed source');
    assert.ok(data.payoutAccounts.some((a) => a.method === 'BANK_ACCOUNT' && a.bankName === undefined), 'an IFSC from a bank outside the known list');
  });

  it('no vendor has switched plan yet (self-serve switch available to every demo partner)', () => {
    for (const v of data.vendors) assert.equal(v.commissionPlanChangedAt, undefined);
  });
});

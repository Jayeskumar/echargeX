/// <reference types="node" />
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  addToRating,
  bankNameForIfsc,
  canChangePlanSelfServe,
  maskUpiId,
  PLAN_CHANGE_COOLDOWN_DAYS,
  reviewAuthorName,
  validatePayoutAccountInput,
} from '../commerce';

describe('service reviews', () => {
  it('shows only first name and last initial', () => {
    assert.equal(reviewAuthorName('Aarav Sharma'), 'Aarav S.');
    assert.equal(reviewAuthorName('  priya   k  rao '), 'priya R.');
    assert.equal(reviewAuthorName('Madonna'), 'Madonna');
    assert.equal(reviewAuthorName('   '), 'EV driver');
  });

  it('folds a new rating into the summary', () => {
    assert.deepEqual(addToRating({ average: 0, count: 0 }, 4), { average: 4, count: 1 });
    assert.deepEqual(addToRating({ average: 4.5, count: 2 }, 3), { average: 4, count: 3 });
  });
});

describe('self-serve plan change', () => {
  const now = new Date('2026-12-28T10:00:00Z');

  it('allows a switch to a different plan', () => {
    assert.deepEqual(canChangePlanSelfServe({ commissionPlan: 'STARTER' }, 'GROWTH', now), { ok: true });
    assert.deepEqual(canChangePlanSelfServe({}, 'ENTERPRISE', now), { ok: true });
  });

  it('refuses the current plan', () => {
    assert.deepEqual(canChangePlanSelfServe({}, 'STARTER', now), { ok: false, reason: 'SAME_PLAN' });
  });

  it('refuses partners on a negotiated rate', () => {
    assert.deepEqual(canChangePlanSelfServe({ commissionPlan: 'ENTERPRISE', commissionRateOverridePct: 4.5 }, 'GROWTH', now), {
      ok: false,
      reason: 'NEGOTIATED_RATE',
    });
    assert.deepEqual(canChangePlanSelfServe({ commissionPlan: 'GROWTH', commissionRateOverridePct: null }, 'STARTER', now), { ok: true });
  });

  it('enforces the cooldown and reports when a switch becomes possible', () => {
    const changed = new Date(now.getTime() - 10 * 86_400_000).toISOString();
    const res = canChangePlanSelfServe({ commissionPlan: 'GROWTH', commissionPlanChangedAt: changed }, 'STARTER', now);
    assert.equal(res.ok, false);
    assert.ok(!res.ok && res.reason === 'COOLDOWN');
    assert.equal(!res.ok && res.availableAt, new Date(Date.parse(changed) + PLAN_CHANGE_COOLDOWN_DAYS * 86_400_000).toISOString());
    const longAgo = new Date(now.getTime() - (PLAN_CHANGE_COOLDOWN_DAYS + 1) * 86_400_000).toISOString();
    assert.deepEqual(canChangePlanSelfServe({ commissionPlan: 'GROWTH', commissionPlanChangedAt: longAgo }, 'STARTER', now), { ok: true });
  });
});

describe('payout account', () => {
  it('accepts a valid bank account and UPI id', () => {
    assert.deepEqual(
      validatePayoutAccountInput({ method: 'BANK_ACCOUNT', accountHolderName: 'Voltaro Energy Pvt Ltd', accountNumber: '5010 0123 4567 89', ifsc: 'hdfc0001234' }),
      { ok: true },
    );
    assert.deepEqual(validatePayoutAccountInput({ method: 'UPI', accountHolderName: 'Priya K', upiId: 'priya.k@okhdfc' }), { ok: true });
  });

  it('reports the first missing or invalid field', () => {
    assert.deepEqual(validatePayoutAccountInput({ method: 'BANK_ACCOUNT', accountHolderName: ' ' }), { ok: false, field: 'accountHolderName', reason: 'REQUIRED' });
    assert.deepEqual(validatePayoutAccountInput({ method: 'BANK_ACCOUNT', accountHolderName: 'Ab', accountNumber: '12345' }), {
      ok: false,
      field: 'accountNumber',
      reason: 'INVALID',
    });
    assert.deepEqual(validatePayoutAccountInput({ method: 'BANK_ACCOUNT', accountHolderName: 'Ab', accountNumber: '123456789', ifsc: 'HDFC1234567' }), {
      ok: false,
      field: 'ifsc',
      reason: 'INVALID',
    });
    assert.deepEqual(validatePayoutAccountInput({ method: 'UPI', accountHolderName: 'Ab', upiId: 'no-handle' }), { ok: false, field: 'upiId', reason: 'INVALID' });
    assert.deepEqual(validatePayoutAccountInput({ method: 'UPI', accountHolderName: 'Ab' }), { ok: false, field: 'upiId', reason: 'REQUIRED' });
  });

  it('masks UPI ids and names banks from the IFSC', () => {
    assert.equal(maskUpiId('priya.k@okhdfc'), 'pr****@okhdfc');
    assert.equal(bankNameForIfsc('sbin0001234'), 'State Bank of India');
    assert.equal(bankNameForIfsc('ZZZZ0001234'), undefined);
  });
});

import type { WalletTransaction } from '@echargex/shared';

import { transactionHref } from './transactionLinks';

const base: WalletTransaction = {
  id: 't1',
  type: 'TOP_UP',
  amountMinor: 50_000,
  currency: 'INR',
  description: 'Wallet top-up',
  balanceAfterMinor: 150_000,
  createdAt: '2026-12-24T10:00:00Z',
};

describe('transactionHref', () => {
  it('opens the booking for service payments and refunds', () => {
    expect(transactionHref({ ...base, type: 'SERVICE_PAYMENT', reference: { kind: 'BOOKING', id: 'b1' } })).toEqual({ pathname: '/bookings/[id]', params: { id: 'b1' } });
    expect(transactionHref({ ...base, type: 'REFUND', reference: { kind: 'BOOKING', id: 'b1' } })).toEqual({ pathname: '/bookings/[id]', params: { id: 'b1' } });
  });

  it('opens the receipt for charging payments only', () => {
    expect(transactionHref({ ...base, type: 'CHARGING_PAYMENT', reference: { kind: 'SESSION', id: 's1' } })).toEqual({ pathname: '/charge/receipt/[id]', params: { id: 's1' } });
    expect(transactionHref({ ...base, type: 'RESERVATION_FEE', reference: { kind: 'SESSION', id: 's1' } })).toBeNull();
  });

  it('has no destination for top-ups', () => {
    expect(transactionHref({ ...base, reference: { kind: 'TOP_UP', id: 'x' } })).toBeNull();
    expect(transactionHref(base)).toBeNull();
  });
});

import { SERVICE_REVIEW_COMMENT_MAX, type ServiceBooking } from '@echargex/shared';

import {
  makeServiceReviewSchema,
  pickBookingToRate,
  RATE_PROMPT_WINDOW_MS,
  toServiceReviewInput,
} from './reviewLogic';

const schema = makeServiceReviewSchema({ rating: 'rating', tooLong: 'long' });
const messages = (input: unknown) => {
  const r = schema.safeParse(input);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('service review schema', () => {
  it('requires 1..5 whole stars', () => {
    expect(messages({ rating: 0, comment: '' })).toEqual(['rating']);
    expect(messages({ rating: 6, comment: '' })).toEqual(['rating']);
    expect(messages({ rating: 3.5, comment: '' })).toEqual(['rating']);
    for (const rating of [1, 2, 3, 4, 5]) expect(messages({ rating, comment: '' })).toEqual([]);
  });

  it('caps the trimmed comment at SERVICE_REVIEW_COMMENT_MAX', () => {
    expect(messages({ rating: 4, comment: 'x'.repeat(SERVICE_REVIEW_COMMENT_MAX) })).toEqual([]);
    expect(messages({ rating: 4, comment: `  ${'x'.repeat(SERVICE_REVIEW_COMMENT_MAX)}  ` })).toEqual([]);
    expect(messages({ rating: 4, comment: 'x'.repeat(SERVICE_REVIEW_COMMENT_MAX + 1) })).toEqual(['long']);
  });
});

describe('toServiceReviewInput', () => {
  it('trims the comment and omits blank ones', () => {
    expect(toServiceReviewInput({ rating: 5, comment: '  Quick and friendly  ' })).toEqual({
      rating: 5,
      comment: 'Quick and friendly',
    });
    expect(toServiceReviewInput({ rating: 2, comment: '   ' })).toEqual({ rating: 2 });
  });
});

describe('pickBookingToRate', () => {
  const now = Date.parse('2027-01-20T12:00:00.000Z');
  const booking = (id: string, patch: Partial<ServiceBooking>): ServiceBooking => ({
    id,
    serviceId: 's',
    serviceTitle: `Service ${id}`,
    category: 'EV_SERVICE',
    vendorId: 'v',
    vendorName: 'MotoMend',
    userId: 'u',
    userName: 'Aarav Sharma',
    scheduledAt: '2027-01-15T05:30:00.000Z',
    status: 'COMPLETED',
    amountMinor: 100_00,
    currency: 'INR',
    paymentStatus: 'PAID',
    createdAt: '2027-01-10T00:00:00.000Z',
    updatedAt: '2027-01-15T07:00:00.000Z',
    ...patch,
  });
  const review = {
    id: 'r',
    serviceId: 's',
    bookingId: 'x',
    vendorId: 'v',
    authorName: 'Aarav S.',
    rating: 4,
    createdAt: '2027-01-16T00:00:00.000Z',
  };

  it('picks the most recently completed, unreviewed booking', () => {
    const list = [
      booking('older', { completedAt: '2027-01-12T07:00:00.000Z' }),
      booking('newest', { completedAt: '2027-01-18T07:00:00.000Z' }),
      booking('rated', { completedAt: '2027-01-19T07:00:00.000Z', review }),
      booking('open', { status: 'CONFIRMED' }),
      booking('cancelled', { status: 'CANCELLED' }),
    ];
    expect(pickBookingToRate(list, now)?.id).toBe('newest');
  });

  it('skips dismissed bookings and jobs outside the prompt window', () => {
    const stale = booking('stale', { completedAt: new Date(now - RATE_PROMPT_WINDOW_MS - 1).toISOString() });
    const fresh = booking('fresh', { completedAt: '2027-01-18T07:00:00.000Z' });
    expect(pickBookingToRate([stale], now)).toBeUndefined();
    expect(pickBookingToRate([stale, fresh], now, new Set(['fresh']))).toBeUndefined();
    expect(pickBookingToRate([fresh], now)?.id).toBe('fresh');
  });

  it('falls back to updatedAt when completedAt is missing', () => {
    expect(pickBookingToRate([booking('legacy', {})], now)?.id).toBe('legacy');
  });
});

import type { ServiceBooking } from '@echargex/shared';

import { bookingReference, bookingTimeline, canRateBooking, refundedAmountMinor } from './bookingDetails';

const base: ServiceBooking = {
  id: '3f2a9c1e-77aa-4b1c-9d2e-000000000001',
  serviceId: 'svc-1',
  serviceTitle: 'Doorstep EV health check',
  category: 'EV_SERVICE',
  vendorId: 'v-1',
  vendorName: 'MotoMend',
  userId: 'u-1',
  userName: 'Aarav Sharma',
  scheduledAt: '2027-01-10T05:30:00.000Z',
  status: 'CONFIRMED',
  amountMinor: 499_00,
  currency: 'INR',
  paymentStatus: 'PAID',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const keys = (b: ServiceBooking) => bookingTimeline(b).map((s) => `${s.key}:${s.status}`);

describe('bookingTimeline', () => {
  it('confirmed: booked done, the rest upcoming', () => {
    expect(keys(base)).toEqual(['booked:complete', 'inProgress:upcoming', 'completed:upcoming']);
    expect(bookingTimeline(base)[0]!.at).toBe(base.createdAt);
  });

  it('in progress: the job step is current and carries startedAt', () => {
    const b = { ...base, status: 'IN_PROGRESS' as const, startedAt: '2027-01-10T05:35:00.000Z' };
    expect(keys(b)).toEqual(['booked:complete', 'inProgress:current', 'completed:upcoming']);
    expect(bookingTimeline(b)[1]!.at).toBe(b.startedAt);
  });

  it('completed: every step done; completedAt falls back to updatedAt', () => {
    const b = { ...base, status: 'COMPLETED' as const, updatedAt: '2027-01-10T07:00:00.000Z' };
    expect(keys(b)).toEqual(['booked:complete', 'inProgress:complete', 'completed:complete']);
    expect(bookingTimeline(b)[2]!.at).toBe(b.updatedAt);
    expect(bookingTimeline({ ...b, completedAt: '2027-01-10T06:45:00.000Z' })[2]!.at).toBe(
      '2027-01-10T06:45:00.000Z',
    );
  });

  it('cancelled before work: Booked → Cancelled (error step)', () => {
    const b = {
      ...base,
      status: 'CANCELLED' as const,
      cancelledAt: '2027-01-02T09:00:00.000Z',
      cancelledBy: 'DRIVER' as const,
    };
    expect(keys(b)).toEqual(['booked:complete', 'cancelled:error']);
    expect(bookingTimeline(b)[1]!.at).toBe(b.cancelledAt);
  });

  it('cancelled mid-job keeps the In progress step', () => {
    const b = {
      ...base,
      status: 'CANCELLED' as const,
      startedAt: '2027-01-10T05:35:00.000Z',
      cancelledBy: 'PARTNER' as const,
    };
    expect(keys(b)).toEqual(['booked:complete', 'inProgress:complete', 'cancelled:error']);
    expect(bookingTimeline(b)[2]!.at).toBe(b.updatedAt);
  });
});

describe('refundedAmountMinor', () => {
  it('uses refundedMinor when present', () => {
    expect(refundedAmountMinor({ ...base, paymentStatus: 'REFUNDED', refundedMinor: 250_00 })).toBe(250_00);
    expect(refundedAmountMinor({ ...base, refundedMinor: 0 })).toBeUndefined();
  });

  it('falls back to the full amount for older refunded bookings', () => {
    expect(refundedAmountMinor({ ...base, paymentStatus: 'REFUNDED' })).toBe(499_00);
    expect(refundedAmountMinor(base)).toBeUndefined();
  });
});

describe('canRateBooking', () => {
  it('only completed, unreviewed bookings', () => {
    expect(canRateBooking({ status: 'COMPLETED' })).toBe(true);
    expect(canRateBooking({ status: 'CONFIRMED' })).toBe(false);
    expect(canRateBooking({ status: 'IN_PROGRESS' })).toBe(false);
    expect(canRateBooking({ status: 'CANCELLED' })).toBe(false);
    const review = {
      id: 'r',
      serviceId: 's',
      bookingId: 'b',
      vendorId: 'v',
      authorName: 'Aarav S.',
      rating: 5,
      createdAt: base.createdAt,
    };
    expect(canRateBooking({ status: 'COMPLETED', review })).toBe(false);
  });
});

it('bookingReference is the first 8 hex digits, upper-cased', () => {
  expect(bookingReference(base.id)).toBe('3F2A9C1E');
});

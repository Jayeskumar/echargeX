import type { ServiceBooking } from '@echargex/shared';

import type { StepStatus } from '@/components/ui';

/** Steps of a booking's life: Booked → In progress → Completed, or Booked → (In progress) → Cancelled. */
export type BookingStepKey = 'booked' | 'inProgress' | 'completed' | 'cancelled';

export interface BookingStep {
  key: BookingStepKey;
  status: StepStatus;
  /** When the step happened (ISO), if known. */
  at?: string;
}

type TimelineFields = Pick<
  ServiceBooking,
  'status' | 'createdAt' | 'updatedAt' | 'startedAt' | 'completedAt' | 'cancelledAt'
>;

/**
 * Status timeline of a booking. Partners may jump straight from CONFIRMED to COMPLETED, so a
 * completed job without `startedAt` still shows "In progress" as done (just without a time).
 */
export function bookingTimeline(b: TimelineFields): BookingStep[] {
  const booked: BookingStep = { key: 'booked', status: 'complete', at: b.createdAt };
  switch (b.status) {
    case 'CONFIRMED':
      return [booked, { key: 'inProgress', status: 'upcoming' }, { key: 'completed', status: 'upcoming' }];
    case 'IN_PROGRESS':
      return [
        booked,
        { key: 'inProgress', status: 'current', at: b.startedAt },
        { key: 'completed', status: 'upcoming' },
      ];
    case 'COMPLETED':
      return [
        booked,
        { key: 'inProgress', status: 'complete', at: b.startedAt },
        { key: 'completed', status: 'complete', at: b.completedAt ?? b.updatedAt },
      ];
    case 'CANCELLED': {
      const steps: BookingStep[] = [booked];
      if (b.startedAt) steps.push({ key: 'inProgress', status: 'complete', at: b.startedAt });
      steps.push({ key: 'cancelled', status: 'error', at: b.cancelledAt ?? b.updatedAt });
      return steps;
    }
  }
}

/**
 * Amount returned to the wallet, or undefined when nothing was refunded. Older bookings (before
 * `refundedMinor` existed) fall back to the full amount when the payment is marked REFUNDED.
 */
export function refundedAmountMinor(
  b: Pick<ServiceBooking, 'refundedMinor' | 'paymentStatus' | 'amountMinor'>,
): number | undefined {
  if (typeof b.refundedMinor === 'number') return b.refundedMinor > 0 ? b.refundedMinor : undefined;
  return b.paymentStatus === 'REFUNDED' ? b.amountMinor : undefined;
}

/** Only COMPLETED bookings can be rated, and only once. */
export const canRateBooking = (b: Pick<ServiceBooking, 'status' | 'review'>): boolean =>
  b.status === 'COMPLETED' && !b.review;

/** Short, human booking reference shown to drivers and partners. */
export const bookingReference = (id: string): string => id.replace(/-/g, '').slice(0, 8).toUpperCase();

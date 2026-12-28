import type { ServiceBooking } from '@echargex/shared';
import { screen } from '@testing-library/react-native';
import React from 'react';

import '@/i18n';

import { renderWithProviders } from '../testUtils';
import { BookingCard, bookingOutcome } from './BookingCard';

const base: ServiceBooking = {
  id: 'b1',
  serviceId: 's1',
  serviceTitle: 'EV health check',
  category: 'EV_SERVICE',
  vendorId: 'v1',
  vendorName: 'Volt Care',
  userId: 'u1',
  userName: 'Asha Rao',
  scheduledAt: '2026-12-20T10:00:00Z',
  status: 'COMPLETED',
  amountMinor: 1_499_00,
  currency: 'INR',
  paymentStatus: 'PAID',
  completedAt: '2026-12-20T11:30:00Z',
  createdAt: '2026-12-18T10:00:00Z',
  updatedAt: '2026-12-20T11:30:00Z',
};

const render = (b: ServiceBooking) => renderWithProviders(<BookingCard booking={b} onAction={jest.fn()} />);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The card's grouped accessibility label (the row is read as one element). */
const cardLabelContaining = (text: string) => screen.getByLabelText(new RegExp(`^EV health check for Asha Rao.*${esc(text)}`));

describe('BookingCard timeline & reviews', () => {
  it('derives only the facts that apply to the status', () => {
    expect(bookingOutcome(base)).toEqual({ completedAt: base.completedAt, awaitingReview: true });
    expect(bookingOutcome({ ...base, status: 'CANCELLED', cancelledBy: 'DRIVER', refundedMinor: 1_499_00, completedAt: undefined })).toEqual({
      cancelledBy: 'DRIVER',
      refundedMinor: 1_499_00,
      awaitingReview: false,
    });
    expect(bookingOutcome({ ...base, status: 'CANCELLED', cancelledBy: 'PARTNER', refundedMinor: 0 }).refundedMinor).toBeUndefined();
    expect(bookingOutcome({ ...base, status: 'CONFIRMED', cancelledBy: 'DRIVER' })).toEqual({ awaitingReview: false });
  });

  it("shows the driver's stars and comment on completed bookings", async () => {
    await render({
      ...base,
      review: { id: 'r1', serviceId: 's1', bookingId: 'b1', vendorId: 'v1', authorName: 'Asha R.', rating: 4, comment: 'Quick and thorough.', createdAt: '2026-12-21T09:00:00Z' },
    });
    expect(screen.getByTestId('booking-b1-review')).toBeTruthy();
    expect(screen.getByText('Asha R.')).toBeTruthy();
    expect(screen.getByText('“Quick and thorough.”')).toBeTruthy();
    expect(screen.getByLabelText('Rated 4.0 out of 5')).toBeTruthy();
    expect(screen.getByText(/^Completed /)).toBeTruthy();
    expect(cardLabelContaining('Asha R. rated 4 out of 5: Quick and thorough.')).toBeTruthy();
    expect(screen.queryByText('Not rated yet')).toBeNull();
  });

  it('notes completed bookings that are not rated yet', async () => {
    await render(base);
    expect(screen.queryByTestId('booking-b1-review')).toBeNull();
    expect(screen.getByText('Not rated yet')).toBeTruthy();
  });

  it('says who cancelled and what was refunded', async () => {
    await render({ ...base, status: 'CANCELLED', cancelledBy: 'DRIVER', paymentStatus: 'REFUNDED', refundedMinor: 1_499_00, completedAt: undefined });
    expect(screen.getByText('Cancelled by driver')).toBeTruthy();
    expect(screen.getByText('₹1,499 refunded to driver')).toBeTruthy();
    expect(cardLabelContaining('Cancelled by driver. ₹1,499 refunded to driver')).toBeTruthy();
    expect(screen.queryByText('Not rated yet')).toBeNull();
  });

  it('marks partner cancellations as "by you"', async () => {
    await render({ ...base, status: 'CANCELLED', cancelledBy: 'PARTNER', paymentStatus: 'REFUNDED', completedAt: undefined });
    expect(screen.getByText('Cancelled by you')).toBeTruthy();
    expect(screen.getByText('Refunded to driver')).toBeTruthy();
  });
});

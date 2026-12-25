import type { ServiceBooking } from '@echargex/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import '@/i18n';
import { Alert } from 'react-native';

import { renderWithProviders } from '../testUtils';
import { BookingsList, sortBookings } from './BookingsList';

const mockMutate = jest.fn();
const booking = (id: string, status: ServiceBooking['status'], scheduledAt: string): ServiceBooking => ({
  id,
  serviceId: 's1',
  serviceTitle: `Service ${id}`,
  category: 'EV_SERVICE',
  vendorId: 'v1',
  vendorName: 'Volt',
  userId: 'u1',
  userName: 'Asha',
  scheduledAt,
  status,
  amountMinor: 1_499_00,
  currency: 'INR',
  paymentStatus: 'PAID',
  createdAt: scheduledAt,
  updatedAt: scheduledAt,
});
const mockList = [booking('b1', 'CONFIRMED', '2026-12-27T10:00:00Z'), booking('b2', 'IN_PROGRESS', '2026-12-25T10:00:00Z')];

jest.mock('@/api/hooks', () => ({
  useVendorBookings: () => ({ data: mockList, isPending: false, isError: false, isRefetching: false, refetch: jest.fn() }),
  useUpdateBookingStatus: () => ({ mutate: mockMutate, isPending: false }),
}));

describe('BookingsList', () => {
  beforeEach(() => mockMutate.mockReset());

  it('sorts active bookings first, soonest first', () => {
    const done = booking('b3', 'COMPLETED', '2026-12-26T10:00:00Z');
    expect(sortBookings([done, ...mockList]).map((b) => b.id)).toEqual(['b2', 'b1', 'b3']);
  });

  it('starts and completes bookings directly', async () => {
    await renderWithProviders(<BookingsList />);
    await fireEvent.press(screen.getByTestId('booking-b1-start'));
    expect(mockMutate).toHaveBeenCalledWith({ id: 'b1', status: 'IN_PROGRESS' }, expect.any(Object));
    await act(async () => mockMutate.mock.calls[0]![1].onSettled());
    await fireEvent.press(screen.getByTestId('booking-b2-complete'));
    expect(mockMutate).toHaveBeenLastCalledWith({ id: 'b2', status: 'COMPLETED' }, expect.any(Object));
  });

  it('asks before cancelling', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWithProviders(<BookingsList />);
    await fireEvent.press(screen.getByTestId('booking-b1-cancel'));
    expect(mockMutate).not.toHaveBeenCalled();
    await act(async () => alert.mock.calls[0]![2]![1]!.onPress!());
    expect(mockMutate).toHaveBeenCalledWith({ id: 'b1', status: 'CANCELLED' }, expect.any(Object));
    alert.mockRestore();
  });

  it('hides actions in read-only mode', async () => {
    await renderWithProviders(<BookingsList readOnly />);
    expect(screen.getByTestId('booking-b1-start')).toBeDisabled();
  });
});

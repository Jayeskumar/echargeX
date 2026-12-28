import type { Vendor } from '@echargex/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import { renderWithProviders } from '@/features/vendor/testUtils';

import { AdminVendorDetailScreen, availableActions } from './AdminVendorDetailScreen';
import { validateReason } from './components/ReasonSheet';

const mockMutate = jest.fn();
const mockCommission = jest.fn();
const vendor: Vendor = {
  id: 'v-pending',
  name: 'ChargeKart',
  legalName: 'ChargeKart Mobility LLP',
  taxId: '29ABCDE1234F1Z5',
  supportEmail: 'help@chargekart.in',
  supportPhone: '+91 80 1111 2222',
  brandColor: '#7C3AED',
  address: { line1: '5 Residency Rd', city: 'Bengaluru', state: 'Karnataka', postalCode: '560025', country: 'IN' },
  status: 'PENDING',
  stationCount: 0,
  rating: { average: 0, count: 0 },
  categories: ['CHARGING_NETWORK', 'EV_SERVICE'],
  commissionPlan: 'STARTER',
  createdAt: '2026-12-20T10:00:00Z',
  updatedAt: '2026-12-20T10:00:00Z',
};

jest.mock('expo-router', () => ({ Stack: { Screen: () => null } }));
jest.mock('@/api/hooks/admin', () => ({
  useAdminVendors: () => ({ data: [vendor], isPending: false, isError: false, isRefetching: false, refetch: jest.fn() }),
  useSetVendorStatus: () => ({ mutate: mockMutate, isPending: false }),
}));
jest.mock('@/api/hooks', () => ({
  useCommissionPlans: () => ({ data: undefined, isPending: true }),
  useSetVendorCommission: () => ({ mutate: mockCommission, isPending: false }),
}));

describe('admin vendor moderation', () => {
  beforeEach(() => {
    mockMutate.mockReset();
    mockCommission.mockReset();
  });

  it('offers the right actions per status', () => {
    expect(availableActions('PENDING')).toEqual(['approve', 'reject']);
    expect(availableActions('APPROVED')).toEqual(['suspend']);
    expect(availableActions('REJECTED')).toEqual(['approve']);
    expect(availableActions('SUSPENDED')).toEqual(['reinstate']);
    expect(validateReason('  ')).toBe('required');
    expect(validateReason('too short')).toBe('tooShort');
    expect(validateReason('GSTIN does not match')).toBeNull();
  });

  it('shows business details and approves after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWithProviders(<AdminVendorDetailScreen id="v-pending" />);
    expect(screen.getByText('ChargeKart Mobility LLP')).toBeTruthy();
    expect(screen.getByText('29ABCDE1234F1Z5')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('admin-action-approve'));
    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      buttons[1]!.onPress!();
    });
    expect(mockMutate).toHaveBeenCalledWith({ id: 'v-pending', status: 'APPROVED', reason: undefined }, expect.any(Object));
    alert.mockRestore();
  });

  it('requires a reason to reject', async () => {
    await renderWithProviders(<AdminVendorDetailScreen id="v-pending" />);
    await fireEvent.press(screen.getByTestId('admin-action-reject'));
    await fireEvent.press(screen.getByTestId('reason-confirm'));
    expect(screen.getByText('A reason is required.')).toBeTruthy();
    expect(mockMutate).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('reason-input'), 'GSTIN does not match the registered legal name.');
    await fireEvent.press(screen.getByTestId('reason-confirm'));
    expect(mockMutate).toHaveBeenCalledWith(
      { id: 'v-pending', status: 'REJECTED', reason: 'GSTIN does not match the registered legal name.' },
      expect.any(Object),
    );
  });

  it('shows categories and changes the negotiated commission after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWithProviders(<AdminVendorDetailScreen id="v-pending" />);
    expect(screen.getByText('EV service & repair')).toBeTruthy();
    expect(screen.getByText('current · Starter plan')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('admin-commission-override'), '60');
    await fireEvent.press(screen.getByTestId('admin-commission-save'));
    expect(screen.getByText('Must be between 0 and 50%.')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('admin-commission-override'), '6.5');
    expect(screen.getByText('On ₹10,000 the partner keeps ₹9,233 at 6.5%.')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('admin-commission-save'));
    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      buttons[1]!.onPress!();
    });
    expect(mockCommission).toHaveBeenCalledWith({ id: 'v-pending', plan: 'STARTER', rateOverridePct: 6.5 }, expect.any(Object));
    alert.mockRestore();
  });

  it('handles unknown vendor ids', async () => {
    await renderWithProviders(<AdminVendorDetailScreen id="nope" />);
    expect(screen.getByText('Partner not found')).toBeTruthy();
  });
});

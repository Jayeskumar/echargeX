import type { Vendor } from '@echargex/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import '@/i18n';

import { renderWithProviders } from '../testUtils';
import { ServiceFormScreen } from './ServiceFormScreen';

const mockCreate = jest.fn();
const mockVendor: { current: Vendor } = {
  current: {
    id: 'v1',
    name: 'Volt Care',
    legalName: 'Volt Care Pvt Ltd',
    taxId: '29ABCDE1234F1Z5',
    supportEmail: 'help@voltcare.in',
    supportPhone: '+91 80 1111 2222',
    brandColor: '#00A366',
    address: { line1: '1 MG Rd', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', country: 'IN' },
    status: 'PENDING',
    stationCount: 0,
    rating: { average: 0, count: 0 },
    categories: ['EV_SERVICE', 'ROADSIDE_ASSISTANCE'],
    commissionPlan: 'STARTER',
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
};

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  usePreventRemove: () => jest.fn(),
  router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/api/hooks/vendor', () => ({
  useMyVendor: () => ({ data: mockVendor.current, isPending: false, isError: false }),
}));
jest.mock('@/api/hooks', () => ({
  useVendorServices: () => ({ data: [], isPending: false, isError: false }),
  useCreateService: () => ({ mutate: mockCreate, isPending: false }),
  useUpdateService: () => ({ mutate: jest.fn(), isPending: false }),
  useDeleteService: () => ({ mutate: jest.fn(), isPending: false }),
}));

describe('ServiceFormScreen', () => {
  beforeEach(() => mockCreate.mockReset());

  it('limits categories, shows the payout and saves a draft while pending', async () => {
    await renderWithProviders(<ServiceFormScreen />);
    expect(screen.getByTestId('choice-EV_SERVICE')).toBeTruthy();
    expect(screen.queryByTestId('choice-EV_RENTAL')).toBeNull();
    expect(screen.getByTestId('field-service-publish')).toBeDisabled();

    await fireEvent.changeText(screen.getByTestId('field-service-title'), 'Full EV health check');
    await fireEvent.changeText(screen.getByTestId('field-service-description'), 'Battery diagnostics and brake inspection.');
    await fireEvent.changeText(screen.getByTestId('field-service-price'), '1,000');
    expect(screen.getByText('You receive ₹882 per booking')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByTestId('service-save'));
    });
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ category: 'EV_SERVICE', priceMinor: 1_000_00, serviceArea: 'Bengaluru', isPublished: false }),
      expect.any(Object),
    );
  });

  it('blocks invalid prices', async () => {
    await renderWithProviders(<ServiceFormScreen />);
    await fireEvent.changeText(screen.getByTestId('field-service-title'), 'Tow');
    await fireEvent.changeText(screen.getByTestId('field-service-description'), 'Flatbed towing within city limits.');
    await fireEvent.changeText(screen.getByTestId('field-service-price'), '0');
    await act(async () => {
      fireEvent.press(screen.getByTestId('service-save'));
    });
    expect(screen.getByText('Price must be more than ₹0.')).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();
  });
});

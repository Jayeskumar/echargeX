import type { PlatformRevenue } from '@echargex/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import '@/i18n';

import { renderWithProviders } from '@/features/vendor/testUtils';

import { AdminRevenueScreen, categoryRows } from './AdminRevenueScreen';

const mockPush = jest.fn();
const mockRevenue = jest.fn();
const revenue: PlatformRevenue = {
  currency: 'INR',
  periodDays: 30,
  gmvMinor: 12_00_000_00,
  commissionMinor: 1_02_000_00,
  taxOnCommissionMinor: 18_360_00,
  subscriptionMinor: 29_998_00,
  payoutsDueMinor: 2_40_000_00,
  transactions: 812,
  takeRatePct: 8.5,
  partnersByCategory: { CHARGING_NETWORK: 6, BATTERY_SWAP: 1, EV_SERVICE: 3, HOME_CHARGER_INSTALL: 0, ROADSIDE_ASSISTANCE: 2, EV_RENTAL: 0, INSURANCE: 0, ACCESSORIES: 0 },
  daily: [{ date: '2026-12-24', grossMinor: 40_000_00, commissionMinor: 3_400_00 }],
  topPartners: [{ vendorId: 'v9', name: 'Voltaro', category: 'CHARGING_NETWORK', gmvMinor: 6_00_000_00, commissionMinor: 42_000_00 }],
};

jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('@/api/hooks', () => ({ usePlatformRevenue: (days: number) => mockRevenue(days) }));

describe('AdminRevenueScreen', () => {
  beforeEach(() => mockRevenue.mockReturnValue({ data: revenue, isPending: false, isError: false, refetch: jest.fn() }));

  it('ranks categories by partner count', () => {
    const rows = categoryRows(revenue.partnersByCategory);
    expect(rows[0]).toMatchObject({ category: 'CHARGING_NETWORK', count: 6, share: 0.5 });
    expect(rows.map((r) => r.category).slice(0, 3)).toEqual(['CHARGING_NETWORK', 'EV_SERVICE', 'ROADSIDE_ASSISTANCE']);
    expect(categoryRows({})[0]!.share).toBe(0);
  });

  it('shows revenue KPIs and opens a top partner', async () => {
    await renderWithProviders(<AdminRevenueScreen />);
    expect(screen.getByText('₹1,31,998')).toBeTruthy();
    expect(screen.getByText('₹12,00,000')).toBeTruthy();
    expect(screen.getByText('8.5%')).toBeTruthy();
    expect(screen.getByText('812')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(/Rank 1, Voltaro/));
    expect(mockPush).toHaveBeenCalledWith('/admin/vendor/v9');
    await fireEvent.press(screen.getByTestId('choice-90'));
    expect(mockRevenue).toHaveBeenLastCalledWith(90);
  });
});

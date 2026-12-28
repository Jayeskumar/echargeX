import { DEFAULT_COMMISSION_PLANS, type Payout, type PayoutAccount, type VendorEarnings } from '@echargex/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import '@/i18n';

import { renderWithProviders } from '../testUtils';
import { VendorEarningsScreen } from './VendorEarningsScreen';

const mockEarnings = jest.fn();
const earnings: VendorEarnings = {
  vendorId: 'v1',
  currency: 'INR',
  plan: DEFAULT_COMMISSION_PLANS.STARTER,
  effectiveRatePct: 10,
  periodDays: 30,
  grossMinor: 3_00_000_00,
  commissionMinor: 30_000_00,
  taxOnCommissionMinor: 5_400_00,
  netMinor: 2_64_600_00,
  pendingPayoutMinor: 40_000_00,
  paidOutMinor: 2_24_600_00,
  transactions: 120,
  nextPayoutDate: '2026-12-28T00:00:00Z',
  daily: [
    { date: '2026-12-23', grossMinor: 10_000_00, commissionMinor: 1_000_00 },
    { date: '2026-12-24', grossMinor: 12_000_00, commissionMinor: 1_200_00 },
  ],
  recent: [
    {
      id: 'l1',
      vendorId: 'v1',
      kind: 'SERVICE',
      referenceId: 'b1',
      description: 'EV health check',
      grossMinor: 1_499_00,
      commissionMinor: 149_90,
      taxOnCommissionMinor: 26_98,
      netMinor: 1_322_12,
      currency: 'INR',
      occurredAt: '2026-12-24T10:00:00Z',
    },
  ],
};
const payouts: Payout[] = [
  { id: 'p1', vendorId: 'v1', amountMinor: 50_000_00, currency: 'INR', status: 'PAID', periodFrom: '2026-12-08T00:00:00Z', periodTo: '2026-12-14T00:00:00Z', paidAt: '2026-12-16T00:00:00Z', reference: 'UTR123' },
  { id: 'p2', vendorId: 'v1', amountMinor: 40_000_00, currency: 'INR', status: 'SCHEDULED', periodFrom: '2026-12-15T00:00:00Z', periodTo: '2026-12-21T00:00:00Z' },
];

const hdfc: PayoutAccount = {
  vendorId: 'v1',
  method: 'BANK_ACCOUNT',
  accountHolderName: 'Volt Care Pvt Ltd',
  bankAccountLast4: '4821',
  ifsc: 'HDFC0001234',
  bankName: 'HDFC Bank',
  status: 'VERIFIED',
  updatedAt: '2026-12-01T00:00:00Z',
};
const mockPayoutAccount: { current: PayoutAccount | null } = { current: hdfc };

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/api/hooks', () => ({
  useVendorEarnings: (days: number) => mockEarnings(days),
  useVendorPayouts: () => ({ data: payouts, isPending: false, isError: false, refetch: jest.fn() }),
  useCommissionPlans: () => ({ data: Object.values(jest.requireActual('@echargex/shared').DEFAULT_COMMISSION_PLANS) }),
  usePayoutAccount: () => ({ data: mockPayoutAccount.current, isPending: false, isError: false, isSuccess: true }),
}));

describe('VendorEarningsScreen', () => {
  beforeEach(() => {
    mockEarnings.mockReset();
    mockEarnings.mockReturnValue({ data: earnings, isPending: false, isError: false, refetch: jest.fn() });
    mockPayoutAccount.current = hdfc;
    jest.mocked(router.push).mockClear();
  });

  it('shows transparent KPIs, the plan, upgrade economics and payouts', async () => {
    await renderWithProviders(<VendorEarningsScreen />);
    expect(mockEarnings).toHaveBeenCalledWith(30);
    expect(screen.getAllByText('₹2,64,600').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹30,000').length).toBeGreaterThan(0);
    expect(screen.getAllByText('₹5,400').length).toBeGreaterThan(0);
    expect(screen.getByText('Starter')).toBeTruthy();
    // ₹3L/month on Starter → Growth at 7% saves ₹10,620 − ₹4,999 = ₹5,621 per month.
    expect(screen.getByTestId('upgrade-explainer')).toBeTruthy();
    expect(screen.getByText(/save you about ₹5,621 every month/)).toBeTruthy();
    expect(screen.getByText('EV health check')).toBeTruthy();
    expect(screen.getByTestId('payout-p1')).toBeTruthy();
    expect(screen.getByText(/UTR123/)).toBeTruthy();
  });

  it('sends the upgrade CTA to the self-serve plan screen with the plan preselected', async () => {
    await renderWithProviders(<VendorEarningsScreen />);
    await fireEvent.press(screen.getByTestId('earnings-upgrade-cta'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/vendor/plan', params: { plan: 'GROWTH' } });
  });

  it('offers plan comparison when already on the lowest rate', async () => {
    mockEarnings.mockReturnValue({
      data: { ...earnings, plan: DEFAULT_COMMISSION_PLANS.ENTERPRISE, effectiveRatePct: 5 },
      isPending: false,
      isError: false,
      refetch: jest.fn(),
    });
    await renderWithProviders(<VendorEarningsScreen />);
    expect(screen.queryByTestId('earnings-upgrade-cta')).toBeNull();
    await fireEvent.press(screen.getByTestId('earnings-compare-plans'));
    expect(router.push).toHaveBeenCalledWith('/vendor/plan');
  });

  it('shows where payouts go, read naturally, and links to change it', async () => {
    await renderWithProviders(<VendorEarningsScreen />);
    expect(screen.getByText(/Paid to HDFC Bank ••4821/)).toBeTruthy();
    const line = screen.getByTestId('earnings-payout-destination');
    expect(line.props.accessibilityLabel).toBe('Payouts are paid to HDFC Bank account ending in 4 8 2 1. Change payout account');
    await fireEvent.press(line);
    expect(router.push).toHaveBeenCalledWith('/vendor/payout-account');
  });

  it('warns with the pending amount when no payout account is added', async () => {
    mockPayoutAccount.current = null;
    await renderWithProviders(<VendorEarningsScreen />);
    expect(screen.getByText('Add a payout account to receive ₹40,000')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Add payout account'));
    expect(router.push).toHaveBeenCalledWith('/vendor/payout-account');
  });

  it('switches period', async () => {
    await renderWithProviders(<VendorEarningsScreen />);
    await fireEvent.press(screen.getByTestId('choice-7'));
    expect(mockEarnings).toHaveBeenLastCalledWith(7);
  });

  it('shows an error state', async () => {
    mockEarnings.mockReturnValue({ data: undefined, isPending: false, isError: true, error: new Error('boom'), refetch: jest.fn() });
    await renderWithProviders(<VendorEarningsScreen />);
    expect(screen.getByText('boom')).toBeTruthy();
  });
});

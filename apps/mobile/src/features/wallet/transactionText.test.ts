import type { WalletTransaction } from '@echargex/shared';

import i18next from '@/i18n';

import { transactionTitle } from './transactionText';

const txn = (type: WalletTransaction['type'], description: string): WalletTransaction => ({
  id: 't',
  type,
  amountMinor: -100,
  currency: 'INR',
  description,
  balanceAfterMinor: 0,
  createdAt: '2026-12-24T10:00:00Z',
});

describe('transactionTitle', () => {
  afterEach(async () => {
    await i18next.changeLanguage('en');
  });

  it('translates the type and keeps the subject', async () => {
    await i18next.changeLanguage('en');
    const t = i18next.getFixedT('en', 'driver');
    expect(transactionTitle(txn('CHARGING_PAYMENT', 'Charging · UB City'), t)).toEqual({ title: 'Charging · UB City', typed: true });
    expect(transactionTitle(txn('TOP_UP', 'Wallet top-up · CARD'), t)).toEqual({ title: 'Top-up · Debit / credit card', typed: true });
    const hi = i18next.getFixedT('hi', 'driver');
    expect(transactionTitle(txn('REFUND', 'Refund · Periodic EV service'), hi).title).toBe('रिफ़ंड · Periodic EV service');
    expect(transactionTitle(txn('TOP_UP', 'Wallet top-up · NETBANKING'), hi).title).toBe('टॉप-अप · नेट बैंकिंग');
  });

  it('shows service payments and unstructured descriptions as they are', () => {
    const t = i18next.getFixedT('en', 'driver');
    expect(transactionTitle(txn('SERVICE_PAYMENT', 'Periodic EV service · MotoMend EV Care'), t)).toEqual({ title: 'Periodic EV service · MotoMend EV Care', typed: false });
    expect(transactionTitle(txn('REWARD', 'Welcome bonus'), t)).toEqual({ title: 'Welcome bonus', typed: false });
  });
});

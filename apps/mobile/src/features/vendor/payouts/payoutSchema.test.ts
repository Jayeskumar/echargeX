import { validatePayoutAccountInput, type PayoutAccount } from '@echargex/shared';

import '@/i18n';

import {
  maskedDestination,
  payoutAccountSchema,
  payoutFormDefaults,
  spellOut,
  toPayoutAccountInput,
  upiParts,
  type PayoutAccountFormValues,
} from './payoutSchema';

const bank: PayoutAccountFormValues = {
  method: 'BANK_ACCOUNT',
  accountHolderName: '  Volt  Care Pvt Ltd ',
  accountNumber: '5010 0123 4821',
  confirmAccountNumber: '501001234821',
  ifsc: 'hdfc0001234',
  upiId: 'ignored@okhdfc',
};
const upi: PayoutAccountFormValues = { ...bank, method: 'UPI', accountNumber: '', confirmAccountNumber: '', ifsc: '', upiId: ' priya.k@okhdfc ' };

/** Field → first message, for compact assertions. */
function errors(values: PayoutAccountFormValues): Record<string, string> {
  const r = payoutAccountSchema.safeParse(values);
  if (r.success) return {};
  return Object.fromEntries(r.error.issues.map((i) => [String(i.path[0]), i.message]));
}

describe('payout account schema', () => {
  it('accepts a bank account (spaces in the number, lower-case IFSC) and normalises it for the API', () => {
    expect(errors(bank)).toEqual({});
    const input = toPayoutAccountInput(bank);
    expect(input).toEqual({ method: 'BANK_ACCOUNT', accountHolderName: 'Volt Care Pvt Ltd', accountNumber: '501001234821', ifsc: 'HDFC0001234' });
    // The exact check the demo backend and API run agrees.
    expect(validatePayoutAccountInput(input)).toEqual({ ok: true });
  });

  it('accepts a UPI ID and sends only UPI fields', () => {
    expect(errors(upi)).toEqual({});
    expect(toPayoutAccountInput(upi)).toEqual({ method: 'UPI', accountHolderName: 'Volt Care Pvt Ltd', upiId: 'priya.k@okhdfc' });
  });

  it('requires the confirmation to match the account number', () => {
    expect(errors({ ...bank, confirmAccountNumber: '501001234822' })).toEqual({ confirmAccountNumber: "Account numbers don't match." });
    expect(errors({ ...bank, confirmAccountNumber: '' })).toEqual({ confirmAccountNumber: 'This field is required.' });
  });

  it('reports every bad bank field at once using the shared patterns', () => {
    expect(errors({ ...bank, accountHolderName: ' ', accountNumber: '12345', confirmAccountNumber: '12345', ifsc: 'HDFC1234567' })).toEqual({
      accountHolderName: 'This field is required.',
      accountNumber: 'Enter a valid account number (9–18 digits).',
      ifsc: 'Enter a valid 11-character IFSC, e.g. HDFC0001234.',
    });
    expect(errors({ ...bank, accountNumber: '1234567890123456789', confirmAccountNumber: '1234567890123456789' }).accountNumber).toMatch(/9–18 digits/);
    expect(errors({ ...bank, accountHolderName: 'A' }).accountHolderName).toBe('Enter at least 2 characters.');
    expect(errors({ ...bank, ifsc: '' }).ifsc).toBe('This field is required.');
  });

  it('validates UPI IDs and ignores bank fields for UPI', () => {
    expect(errors({ ...upi, upiId: 'priya' })).toEqual({ upiId: 'Enter a valid UPI ID, e.g. yourname@okhdfc.' });
    expect(errors({ ...upi, upiId: 'priya@ok hdfc' }).upiId).toBeDefined();
    expect(errors({ ...upi, upiId: '' })).toEqual({ upiId: 'This field is required.' });
    expect(errors({ ...upi, accountNumber: 'abc', ifsc: 'nope' })).toEqual({});
  });

  it('starts a change blank (the full number never comes back) but keeps method, holder and IFSC', () => {
    expect(payoutFormDefaults(null, 'Volt Care Pvt Ltd')).toEqual({
      method: 'BANK_ACCOUNT',
      accountHolderName: 'Volt Care Pvt Ltd',
      accountNumber: '',
      confirmAccountNumber: '',
      ifsc: '',
      upiId: '',
    });
    const saved: PayoutAccount = { vendorId: 'v1', method: 'UPI', accountHolderName: 'Priya Nair', upiIdMasked: 'pr****@okhdfc', status: 'VERIFIED', updatedAt: '' };
    expect(payoutFormDefaults(saved, 'Ignored')).toMatchObject({ method: 'UPI', accountHolderName: 'Priya Nair', upiId: '', ifsc: '' });
  });
});

describe('payout display helpers', () => {
  const hdfc = { method: 'BANK_ACCOUNT' as const, bankName: 'HDFC Bank', ifsc: 'HDFC0001234', bankAccountLast4: '4821' };

  it('masks destinations', () => {
    expect(maskedDestination(hdfc)).toBe('HDFC Bank ••4821');
    expect(maskedDestination({ ...hdfc, bankName: undefined, ifsc: 'FDRL0001234' })).toBe('FDRL0001234 ••4821');
    expect(maskedDestination({ method: 'UPI', upiIdMasked: 'pr****@okhdfc' })).toBe('pr****@okhdfc');
  });

  it('prepares masked values for screen readers', () => {
    expect(spellOut('4821')).toBe('4 8 2 1');
    expect(upiParts('pr****@okhdfc')).toEqual({ start: 'pr', handle: 'okhdfc' });
  });
});

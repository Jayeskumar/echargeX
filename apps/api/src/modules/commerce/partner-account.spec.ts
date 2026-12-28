import { PLAN_CHANGE_COOLDOWN_DAYS } from '@echargex/shared';
import { planChangeBlockedDetail, planPayoutAccount } from './partner-account';

describe('planPayoutAccount', () => {
  it('keeps only display-safe parts of a bank account and hands the full number to the provider', () => {
    const res = planPayoutAccount({
      method: 'BANK_ACCOUNT',
      accountHolderName: '  MotoMend Services  ',
      accountNumber: '5010 0123 4543 21',
      ifsc: ' hdfc0001234 ',
      upiId: 'ignored@okhdfc',
    });
    expect(res).toEqual({
      ok: true,
      fundAccount: {
        method: 'BANK_ACCOUNT',
        accountHolderName: 'MotoMend Services',
        accountNumber: '50100123454321',
        ifsc: 'HDFC0001234',
      },
      stored: {
        method: 'BANK_ACCOUNT',
        accountHolderName: 'MotoMend Services',
        bankAccountLast4: '4321',
        ifsc: 'HDFC0001234',
        bankName: 'HDFC Bank',
        upiIdMasked: null,
      },
    });
    expect(JSON.stringify(res.ok && res.stored)).not.toContain('50100123454321');
  });

  it('masks UPI ids and leaves the bank name empty for unknown IFSC prefixes', () => {
    expect(planPayoutAccount({ method: 'UPI', accountHolderName: 'Priya K', upiId: ' priya.k@okhdfc ' })).toEqual({
      ok: true,
      fundAccount: { method: 'UPI', accountHolderName: 'Priya K', upiId: 'priya.k@okhdfc' },
      stored: {
        method: 'UPI',
        accountHolderName: 'Priya K',
        bankAccountLast4: null,
        ifsc: null,
        bankName: null,
        upiIdMasked: 'pr****@okhdfc',
      },
    });
    const other = planPayoutAccount({
      method: 'BANK_ACCOUNT',
      accountHolderName: 'Priya K',
      accountNumber: '123456789',
      ifsc: 'ABCD0123456',
    });
    expect(other.ok && other.stored.bankName).toBeNull();
  });

  it('names the failing field like the shared validator', () => {
    const field = (input: Parameters<typeof planPayoutAccount>[0]) => {
      const res = planPayoutAccount(input);
      return res.ok ? undefined : res.error;
    };
    expect(field({ method: 'CHEQUE' as 'UPI', accountHolderName: 'Priya' })).toEqual({
      field: 'method',
      message: 'method must be one of BANK_ACCOUNT, UPI',
    });
    expect(field({ method: 'UPI', accountHolderName: '  ' })).toEqual({
      field: 'accountHolderName',
      message: 'accountHolderName is required',
    });
    expect(field({ method: 'BANK_ACCOUNT', accountHolderName: 'Priya', accountNumber: '12ab' })?.field).toBe(
      'accountNumber',
    );
    expect(
      field({ method: 'BANK_ACCOUNT', accountHolderName: 'Priya', accountNumber: '123456789', ifsc: 'HDFC1234567' })
        ?.field,
    ).toBe('ifsc');
    expect(field({ method: 'UPI', accountHolderName: 'Priya', upiId: 'not-a-vpa' })?.field).toBe('upiId');
  });
});

describe('planChangeBlockedDetail', () => {
  it('explains each block reason', () => {
    expect(planChangeBlockedDetail('SAME_PLAN', 'GROWTH')).toBe('You are already on the Growth plan.');
    expect(planChangeBlockedDetail('NEGOTIATED_RATE', 'STARTER')).toContain('partner success');
    expect(planChangeBlockedDetail('COOLDOWN', 'STARTER', '2027-01-27T00:00:00.000Z')).toBe(
      `You can switch plan once every ${PLAN_CHANGE_COOLDOWN_DAYS} days; your next switch is possible from 2027-01-27T00:00:00.000Z.`,
    );
  });
});

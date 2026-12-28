/**
 * Pure rules behind the partner account endpoints (self-serve plan change, payout account), kept free of
 * Nest/DB so they are unit-tested directly. Validation is the shared `validatePayoutAccountInput`, so the
 * app, the on-device demo backend and the API accept exactly the same inputs.
 */
import {
  DEFAULT_COMMISSION_PLANS,
  PAYOUT_METHODS,
  PLAN_CHANGE_COOLDOWN_DAYS,
  bankNameForIfsc,
  maskUpiId,
  validatePayoutAccountInput,
  type CommissionPlanId,
  type PayoutAccountField,
  type PayoutAccountInput,
  type PlanChangeBlock,
} from '@echargex/shared';
import { type FieldError } from '../../common/errors/app.exception';
import { type FundAccountRequest } from './payout-provider';

const INVALID_MESSAGES: Record<PayoutAccountField, string> = {
  method: `method must be one of ${PAYOUT_METHODS.join(', ')}`,
  accountHolderName: 'accountHolderName must be 2–100 characters',
  accountNumber: 'accountNumber must be 9–18 digits',
  ifsc: 'ifsc must be a valid IFSC code, e.g. HDFC0001234',
  upiId: 'upiId must be a valid UPI id, e.g. name@okhdfc',
};

/** Display-safe columns of `vendor_payout_accounts` (never the full account number or UPI id). */
export interface StoredPayoutDestination {
  method: PayoutAccountInput['method'];
  accountHolderName: string;
  bankAccountLast4: string | null;
  ifsc: string | null;
  bankName: string | null;
  upiIdMasked: string | null;
}

export type PayoutAccountPlan =
  | { ok: true; stored: StoredPayoutDestination; fundAccount: Omit<FundAccountRequest, 'vendorId'> }
  | { ok: false; error: FieldError };

/**
 * Validates a payout account input and splits it into what the payout provider receives (full details,
 * request-scoped) and what we store (holder name, last 4 digits, upper-case IFSC + bank name, masked UPI id).
 */
export function planPayoutAccount(input: PayoutAccountInput): PayoutAccountPlan {
  const verdict = validatePayoutAccountInput(input);
  if (!verdict.ok) {
    const message = verdict.reason === 'REQUIRED' ? `${verdict.field} is required` : INVALID_MESSAGES[verdict.field];
    return { ok: false, error: { field: verdict.field, message } };
  }
  const accountHolderName = input.accountHolderName.trim();
  if (input.method === 'BANK_ACCOUNT') {
    const accountNumber = (input.accountNumber ?? '').replace(/\s+/g, '');
    const ifsc = (input.ifsc ?? '').trim().toUpperCase();
    return {
      ok: true,
      fundAccount: { method: 'BANK_ACCOUNT', accountHolderName, accountNumber, ifsc },
      stored: {
        method: 'BANK_ACCOUNT',
        accountHolderName,
        bankAccountLast4: accountNumber.slice(-4),
        ifsc,
        bankName: bankNameForIfsc(ifsc) ?? null,
        upiIdMasked: null,
      },
    };
  }
  const upiId = (input.upiId ?? '').trim();
  return {
    ok: true,
    fundAccount: { method: 'UPI', accountHolderName, upiId },
    stored: {
      method: 'UPI',
      accountHolderName,
      bankAccountLast4: null,
      ifsc: null,
      bankName: null,
      upiIdMasked: maskUpiId(upiId),
    },
  };
}

/** Human-readable `detail` for a blocked self-serve plan change (the app keys its copy off `reason`). */
export function planChangeBlockedDetail(
  reason: PlanChangeBlock,
  current: CommissionPlanId,
  availableAt?: string,
): string {
  switch (reason) {
    case 'SAME_PLAN':
      return `You are already on the ${DEFAULT_COMMISSION_PLANS[current].name} plan.`;
    case 'NEGOTIATED_RATE':
      return 'Your commission rate was negotiated with eChargeX. Contact partner success to change your plan.';
    case 'COOLDOWN':
      return `You can switch plan once every ${PLAN_CHANGE_COOLDOWN_DAYS} days${
        availableAt ? `; your next switch is possible from ${availableAt}` : ''
      }.`;
  }
}

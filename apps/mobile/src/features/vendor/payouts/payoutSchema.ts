import {
  BANK_ACCOUNT_PATTERN,
  IFSC_PATTERN,
  PAYOUT_METHODS,
  UPI_ID_PATTERN,
  validatePayoutAccountInput,
  type PayoutAccount,
  type PayoutAccountField,
  type PayoutAccountInput,
  type PayoutMethod,
} from '@echargex/shared';
import { z } from 'zod';

import { vtext } from '../validation';

/** Account numbers are typed in groups ("5010 0123 4821"); the API wants digits only. */
export const normalizeAccountNumber = (value: string): string => value.replace(/\s+/g, '');
/** IFSC is case-insensitive on cheques but always upper-case on the wire. */
export const normalizeIfsc = (value: string): string => value.replace(/\s+/g, '').toUpperCase();
export const normalizeUpiId = (value: string): string => value.trim();

export const HOLDER_NAME_MAX = 100;
export const ACCOUNT_NUMBER_MAX = 18;
export const IFSC_LENGTH = 11;

type FormField = PayoutAccountField | 'confirmAccountNumber';

/** Message key (vendor:validation.*) for a shared-validator failure. */
function messageKey(field: PayoutAccountField, reason: 'REQUIRED' | 'INVALID'): string {
  if (reason === 'REQUIRED') return 'required';
  return field === 'accountHolderName' ? 'payout.holderName' : field === 'method' ? 'payout.method' : `payout.${field}`;
}

/**
 * Payout destination form. Field rules use the shared patterns so every error shows at once; the
 * shared `validatePayoutAccountInput` (the exact check the demo backend and API run) is the final gate.
 */
export const payoutAccountSchema = z
  .object({
    method: z.enum(PAYOUT_METHODS),
    accountHolderName: z.string(),
    accountNumber: z.string(),
    confirmAccountNumber: z.string(),
    ifsc: z.string(),
    upiId: z.string(),
  })
  .superRefine((v, ctx) => {
    let flagged = false;
    const add = (path: FormField, key: string, opts: Record<string, string | number> = {}) => {
      flagged = true;
      ctx.addIssue({ code: 'custom', path: [path], message: vtext(key, opts) });
    };

    const holder = v.accountHolderName.trim();
    if (holder.length === 0) add('accountHolderName', 'required');
    else if (holder.length < 2) add('accountHolderName', 'minChars', { min: 2 });
    else if (holder.length > HOLDER_NAME_MAX) add('accountHolderName', 'tooLong', { max: HOLDER_NAME_MAX });

    if (v.method === 'BANK_ACCOUNT') {
      const account = normalizeAccountNumber(v.accountNumber);
      const confirm = normalizeAccountNumber(v.confirmAccountNumber);
      if (account.length === 0) add('accountNumber', 'required');
      else if (!BANK_ACCOUNT_PATTERN.test(account)) add('accountNumber', 'payout.accountNumber');
      if (confirm.length === 0) add('confirmAccountNumber', 'required');
      else if (account.length > 0 && confirm !== account) add('confirmAccountNumber', 'payout.accountMismatch');
      const ifsc = normalizeIfsc(v.ifsc);
      if (ifsc.length === 0) add('ifsc', 'required');
      else if (!IFSC_PATTERN.test(ifsc)) add('ifsc', 'payout.ifsc');
    } else {
      const upi = normalizeUpiId(v.upiId);
      if (upi.length === 0) add('upiId', 'required');
      else if (!UPI_ID_PATTERN.test(upi)) add('upiId', 'payout.upiId');
    }

    if (!flagged) {
      const shared = validatePayoutAccountInput(toPayoutAccountInput(v));
      if (!shared.ok) add(shared.field, messageKey(shared.field, shared.reason));
    }
  });

export type PayoutAccountFormValues = z.infer<typeof payoutAccountSchema>;

/** Only the fields of the chosen method are sent; everything is normalised. */
export function toPayoutAccountInput(v: PayoutAccountFormValues): PayoutAccountInput {
  const accountHolderName = v.accountHolderName.trim().replace(/\s+/g, ' ');
  if (v.method === 'BANK_ACCOUNT') {
    return { method: 'BANK_ACCOUNT', accountHolderName, accountNumber: normalizeAccountNumber(v.accountNumber), ifsc: normalizeIfsc(v.ifsc) };
  }
  return { method: 'UPI', accountHolderName, upiId: normalizeUpiId(v.upiId) };
}

/**
 * Starting values. The full number / UPI id is never returned by the API, so a change always
 * starts blank; the method and holder name carry over (holder defaults to the legal name).
 */
export function payoutFormDefaults(existing: PayoutAccount | null | undefined, legalName = ''): PayoutAccountFormValues {
  const method: PayoutMethod = existing?.method ?? 'BANK_ACCOUNT';
  return {
    method,
    accountHolderName: existing?.accountHolderName ?? legalName,
    accountNumber: '',
    confirmAccountNumber: '',
    ifsc: existing?.method === 'BANK_ACCOUNT' ? (existing.ifsc ?? '') : '',
    upiId: '',
  };
}

// ---------------------------------------------------------------------------------------------
// Display helpers (masked values only — the full number never reaches the device after saving)
// ---------------------------------------------------------------------------------------------

/** "HDFC Bank ••4821" / "pr****@okhdfc". */
export function maskedDestination(account: Pick<PayoutAccount, 'method' | 'bankName' | 'ifsc' | 'bankAccountLast4' | 'upiIdMasked'>, bankFallback = 'Bank'): string {
  if (account.method === 'UPI') return account.upiIdMasked ?? '';
  const bank = account.bankName ?? account.ifsc ?? bankFallback;
  return account.bankAccountLast4 ? `${bank} ••${account.bankAccountLast4}` : bank;
}

/** "4821" → "4 8 2 1" so screen readers read digits, not "four thousand…". */
export function spellOut(value: string): string {
  return value.replace(/\s+/g, '').split('').join(' ');
}

/** "pr****@okhdfc" → { start: "pr", handle: "okhdfc" } for a natural spoken label. */
export function upiParts(masked: string): { start: string; handle: string } {
  const [name = '', handle = ''] = masked.split('@');
  return { start: name.replace(/\*+/g, ''), handle };
}

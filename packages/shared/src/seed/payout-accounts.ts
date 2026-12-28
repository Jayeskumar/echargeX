/**
 * Seeded partner payout accounts. Only what the contract stores is generated: the last 4 digits
 * of a bank account (never a full number) or a masked UPI id (never the full id).
 */
import { bankNameForIfsc, maskUpiId, type PayoutAccount } from '../commerce';
import type { Vendor } from '../domain';
import { hashString, mulberry32 } from '../ids';

const DAY_MS = 86_400_000;

type AccountSeed = { method: 'BANK_ACCOUNT'; bank: string } | { method: 'UPI'; upiId: string };

/** Payout destination per vendor code. Approved vendors not listed here get a bank account. */
const ACCOUNT_SEEDS: Readonly<Record<string, AccountSeed>> = {
  // Charging networks (VLT = Voltaro, the vendor@echargex.demo partner)
  VLT: { method: 'BANK_ACCOUNT', bank: 'HDFC' },
  CNS: { method: 'BANK_ACCOUNT', bank: 'ICIC' },
  AMW: { method: 'BANK_ACCOUNT', bank: 'UTIB' },
  GLF: { method: 'BANK_ACCOUNT', bank: 'SBIN' },
  ZAP: { method: 'BANK_ACCOUNT', bank: 'KKBK' },
  MVT: { method: 'BANK_ACCOUNT', bank: 'HDFC' },
  KNQ: { method: 'BANK_ACCOUNT', bank: 'YESB' },
  SPW: { method: 'BANK_ACCOUNT', bank: 'IDFB' },
  TVH: { method: 'BANK_ACCOUNT', bank: 'BARB' },
  // Super-app partner brands (MMD = MotoMend EV Care, the service.partner@echargex.demo partner)
  SWS: { method: 'BANK_ACCOUNT', bank: 'HDFC' },
  BTM: { method: 'UPI', upiId: 'battmo.payouts@ybl' },
  MMD: { method: 'UPI', upiId: 'motomend.payouts@okicici' },
  WWT: { method: 'BANK_ACCOUNT', bank: 'KKBK' },
  HVT: { method: 'BANK_ACCOUNT', bank: 'PUNB' },
  RSA: { method: 'BANK_ACCOUNT', bank: 'INDB' },
  RVR: { method: 'BANK_ACCOUNT', bank: 'ICIC' },
  ASI: { method: 'BANK_ACCOUNT', bank: 'UTIB' },
  // Federal Bank is not in IFSC_BANK_NAMES: the app shows the IFSC only.
  SKT: { method: 'BANK_ACCOUNT', bank: 'FDRL' },
};

/**
 * Approved partners deliberately left without a payout account (small STARTER brands), so the
 * "add a payout account" state can be demoed. PENDING vendors never have one either.
 */
export const SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT: readonly string[] = ['TQL', 'CWK'];

const digits = (next: () => number, n: number): string => Array.from({ length: n }, () => String(Math.floor(next() * 10))).join('');

/** One VERIFIED payout account per approved vendor (except SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT). */
export function buildPayoutAccounts(seed: number, vendorsByCode: ReadonlyMap<string, Vendor>, nowMs: number): PayoutAccount[] {
  const accounts: PayoutAccount[] = [];
  for (const [code, vendor] of vendorsByCode) {
    if (vendor.status !== 'APPROVED' || SEED_VENDORS_WITHOUT_PAYOUT_ACCOUNT.includes(code)) continue;
    const next = mulberry32(hashString(`${seed}:payout-account:${code}`));
    const spec = ACCOUNT_SEEDS[code] ?? { method: 'BANK_ACCOUNT', bank: 'SBIN' };
    // Added during onboarding, a few days after sign-up.
    const updatedMs = Math.min(nowMs - DAY_MS, Date.parse(vendor.createdAt) + (2 + Math.floor(next() * 12)) * DAY_MS);
    const account: PayoutAccount = {
      vendorId: vendor.id,
      method: spec.method,
      accountHolderName: vendor.legalName,
      status: 'VERIFIED',
      updatedAt: new Date(updatedMs).toISOString(),
    };
    if (spec.method === 'BANK_ACCOUNT') {
      const ifsc = `${spec.bank}0${digits(next, 6)}`;
      account.bankAccountLast4 = digits(next, 4);
      account.ifsc = ifsc;
      const bankName = bankNameForIfsc(ifsc);
      if (bankName) account.bankName = bankName;
    } else {
      account.upiIdMasked = maskUpiId(spec.upiId);
    }
    accounts.push(account);
  }
  return accounts.sort((a, b) => a.vendorId.localeCompare(b.vendorId));
}

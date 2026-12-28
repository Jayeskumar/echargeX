import { type PayoutMethod } from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

export const PAYOUT_PROVIDER = Symbol('PAYOUT_PROVIDER');

/**
 * The full payout destination. It exists only for the duration of the request: it is handed to the
 * provider and never stored, logged or returned (we keep the provider's reference and display-safe parts).
 */
export interface FundAccountRequest {
  vendorId: string;
  method: PayoutMethod;
  accountHolderName: string;
  /** BANK_ACCOUNT: digits only. */
  accountNumber?: string;
  /** BANK_ACCOUNT: upper-case. */
  ifsc?: string;
  /** UPI: trimmed. */
  upiId?: string;
}

export interface FundAccountResult {
  /** Provider fund-account id, stored as `vendor_payout_accounts.provider_reference`. */
  reference: string;
  status: 'VERIFIED' | 'PENDING_VERIFICATION';
}

/**
 * Seam for the payout rail that sends partners their weekly net. Selected by `PAYMENT_PROVIDER`.
 *
 * TODO(payouts): add a `RazorpayXPayoutProvider`: create a Contact for the vendor, then a Fund Account
 * (`bank_account` or `vpa`), run a ₹1 penny-drop validation and answer PENDING_VERIFICATION until the
 * fund-account validation webhook marks it VERIFIED (keys RAZORPAYX_KEY_ID / RAZORPAYX_KEY_SECRET and the
 * webhook secret from the secret manager; extend the PAYMENT_PROVIDER enum in src/config/env.ts).
 */
export interface PayoutProvider {
  readonly name: string;
  registerFundAccount(req: FundAccountRequest): Promise<FundAccountResult>;
}

/** Instant-verifying payout rail for demos and tests. References look like `SIMULATED-FA-1A2B3C4D5E6F`. */
@Injectable()
export class SimulatedPayoutProvider implements PayoutProvider {
  readonly name = 'simulated';

  registerFundAccount(_req: FundAccountRequest): Promise<FundAccountResult> {
    return Promise.resolve({
      reference: `SIMULATED-FA-${randomBytes(6).toString('hex').toUpperCase()}`,
      status: 'VERIFIED',
    });
  }
}

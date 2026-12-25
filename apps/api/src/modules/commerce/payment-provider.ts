import { type PaymentMethod } from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { randomBytes } from 'node:crypto';

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

export interface ChargeRequest {
  userId: string;
  amountMinor: number;
  currency: string;
  method: PaymentMethod;
}

export interface ChargeResult {
  status: 'SUCCEEDED' | 'FAILED';
  /** Gateway payment id / reference (stored on the wallet transaction). */
  reference: string;
  failureReason?: string;
}

/**
 * Seam for the payment gateway that funds wallet top-ups. Selected by `PAYMENT_PROVIDER`.
 *
 * TODO(payments): add a `RazorpayPaymentProvider` (orders API + checkout on the client, webhook
 * signature verification with RAZORPAY_WEBHOOK_SECRET, keys RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET from the
 * secret manager) and extend the PAYMENT_PROVIDER enum in src/config/env.ts. With a real gateway the
 * top-up becomes two-phase (create order → client pays → webhook credits the wallet idempotently by
 * payment reference) instead of the synchronous charge below.
 */
export interface PaymentProvider {
  readonly name: string;
  charge(req: ChargeRequest): Promise<ChargeResult>;
}

/** Always-succeeding gateway for demos and tests. References look like `SIMULATED-UPI-1A2B3C4D5E6F`. */
@Injectable()
export class SimulatedPaymentProvider implements PaymentProvider {
  readonly name = 'simulated';

  charge(req: ChargeRequest): Promise<ChargeResult> {
    return Promise.resolve({
      status: 'SUCCEEDED',
      reference: `SIMULATED-${req.method}-${randomBytes(6).toString('hex').toUpperCase()}`,
    });
  }
}

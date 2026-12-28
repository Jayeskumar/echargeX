import {
  canChangePlanSelfServe,
  type CommissionPlanId,
  type PayoutAccount,
  type PayoutAccountInput,
  type Vendor,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { DRIZZLE, type Database } from '../../database/database.types';
import { vendorPayoutAccounts, vendors } from '../../database/schema';
import { AuditService } from '../audit/audit.service';
import { VendorsService } from '../vendors/vendors.service';
import { toPayoutAccount } from './commerce.mapper';
import { planChangeBlockedDetail, planPayoutAccount } from './partner-account';
import { PAYOUT_PROVIDER, type PayoutProvider } from './payout-provider';

/** Partner self-service on the business account: commission plan switch and payout destination. */
@Injectable()
export class PartnerAccountService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(PAYOUT_PROVIDER) private readonly payouts: PayoutProvider,
    private readonly vendors: VendorsService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Self-serve plan switch (shared `canChangePlanSelfServe`): REJECTED/SUSPENDED partners are refused (403);
   * a blocked switch answers 409 with `reason` (+ `availableAt` for COOLDOWN) as problem extension members.
   * The vendor row is locked so two concurrent switches cannot both pass the cooldown check. Commission is
   * computed from the vendor's current plan whenever a ledger row is written, so the new plan applies to
   * transactions from now on and existing rows keep the rate they were written with.
   */
  async changePlan(user: AuthUser, vendorId: string, plan: CommissionPlanId, now = new Date()): Promise<Vendor> {
    await this.db.transaction(async (tx) => {
      const [v] = await tx.select().from(vendors).where(eq(vendors.id, vendorId)).for('update');
      if (!v) throw Errors.notFound('Vendor', vendorId);
      if (v.status === 'REJECTED' || v.status === 'SUSPENDED')
        throw Errors.forbidden(`Your partner account is ${v.status}; the commission plan can't be changed.`);
      const verdict = canChangePlanSelfServe(
        {
          commissionPlan: v.commissionPlan,
          commissionRateOverridePct: v.commissionRateOverridePct,
          commissionPlanChangedAt: v.commissionPlanChangedAt?.toISOString(),
        },
        plan,
        now,
      );
      if (!verdict.ok)
        throw Errors.conflict(planChangeBlockedDetail(verdict.reason, v.commissionPlan, verdict.availableAt), {
          reason: verdict.reason,
          ...(verdict.availableAt ? { availableAt: verdict.availableAt } : {}),
        });
      await tx
        .update(vendors)
        .set({ commissionPlan: plan, commissionPlanChangedAt: now })
        .where(eq(vendors.id, vendorId));
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'vendor.plan_changed',
          entityType: 'vendor',
          entityId: vendorId,
          metadata: { from: v.commissionPlan, to: plan },
        },
        tx,
      );
    });
    return this.vendors.getAny(vendorId);
  }

  async getPayoutAccount(vendorId: string): Promise<PayoutAccount | null> {
    const [row] = await this.db.select().from(vendorPayoutAccounts).where(eq(vendorPayoutAccounts.vendorId, vendorId));
    return row ? toPayoutAccount(row) : null;
  }

  /**
   * Creates or replaces the vendor's payout destination. The full account number / UPI id only reach the
   * payout provider; we store its fund-account reference and display-safe parts, and audit method + last 4.
   */
  async upsertPayoutAccount(user: AuthUser, vendorId: string, input: PayoutAccountInput): Promise<PayoutAccount> {
    const planned = planPayoutAccount(input);
    if (!planned.ok) throw Errors.validation('Request validation failed', [planned.error]);
    const fund = await this.payouts.registerFundAccount({ vendorId, ...planned.fundAccount });
    const values = { ...planned.stored, status: fund.status, providerReference: fund.reference };
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(vendorPayoutAccounts)
        .values({ vendorId, ...values })
        .onConflictDoUpdate({ target: vendorPayoutAccounts.vendorId, set: { ...values, updatedAt: sql`now()` } })
        .returning();
      await this.audit.record(
        {
          actor: { type: 'USER', id: user.id },
          action: 'vendor.payout_account_updated',
          entityType: 'vendor',
          entityId: vendorId,
          metadata: {
            method: planned.stored.method,
            ...(planned.stored.bankAccountLast4 ? { last4: planned.stored.bankAccountLast4 } : {}),
          },
        },
        tx,
      );
      return toPayoutAccount(row!);
    });
  }
}

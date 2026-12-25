import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { type Executor } from '../../database/database.types';
import { ledgerEntries, type LedgerEntryRow, type VendorRow } from '../../database/schema';
import { commissionFor } from './money';

/** Append-only partner ledger: commission is computed from the vendor's plan/override at write time. */
@Injectable()
export class LedgerService {
  async record(
    tx: Executor,
    vendor: Pick<VendorRow, 'id' | 'commissionPlan' | 'commissionRateOverridePct'>,
    e: { kind: LedgerEntryRow['kind']; referenceId: string; description: string; grossMinor: number; currency: string },
  ): Promise<LedgerEntryRow> {
    const b = commissionFor(vendor, e.grossMinor);
    const [row] = await tx
      .insert(ledgerEntries)
      .values({
        vendorId: vendor.id,
        kind: e.kind,
        referenceId: e.referenceId,
        description: e.description,
        grossMinor: b.grossMinor,
        commissionMinor: b.commissionMinor,
        taxOnCommissionMinor: b.taxOnCommissionMinor,
        netMinor: b.netMinor,
        plan: vendor.commissionPlan,
        ratePct: b.ratePct,
        currency: e.currency,
      })
      .returning();
    return row!;
  }

  /** Reverses the SERVICE row of a booking (negative REFUND row with the original split); idempotent. */
  async reverse(tx: Executor, referenceId: string, description: string): Promise<void> {
    const originals = await tx.select().from(ledgerEntries).where(eq(ledgerEntries.referenceId, referenceId));
    const refunded = originals.filter((o) => o.kind === 'REFUND').reduce((n, o) => n + o.grossMinor, 0);
    const charged = originals.filter((o) => o.kind === 'SERVICE');
    if (!charged.length || refunded !== 0) return;
    await tx.insert(ledgerEntries).values(
      charged.map((o) => ({
        vendorId: o.vendorId,
        kind: 'REFUND' as const,
        referenceId,
        description,
        grossMinor: -o.grossMinor,
        commissionMinor: -o.commissionMinor,
        taxOnCommissionMinor: -o.taxOnCommissionMinor,
        netMinor: -o.netMinor,
        plan: o.plan,
        ratePct: o.ratePct,
        currency: o.currency,
      })),
    );
  }
}

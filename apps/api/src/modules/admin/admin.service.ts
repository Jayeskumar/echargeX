import { VENDOR_STATUSES, type Paginated, type Vendor, type VendorStatus } from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { DRIZZLE, type Database } from '../../database/database.types';
import { connectors, issues, reviews, stations, users, vendors } from '../../database/schema';
import { AuditService, type AuditLogEntry } from '../audit/audit.service';
import { VendorsRepository } from '../vendors/vendors.repository';
import { VendorsService } from '../vendors/vendors.service';
import { type AdminStatsDto } from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly vendorsRepo: VendorsRepository,
    private readonly vendors: VendorsService,
    private readonly audit: AuditService,
  ) {}

  listVendors(status?: VendorStatus): Promise<Vendor[]> {
    return this.vendors.listAll(status);
  }

  /**
   * Platform admins may move a vendor to any lifecycle status. Approval clears the status reason;
   * suspension immediately hides all of the vendor's stations from drivers and disables its API keys.
   */
  async setVendorStatus(admin: AuthUser, vendorId: string, status: VendorStatus, reason?: string): Promise<Vendor> {
    await this.db.transaction(async (tx) => {
      const current = await this.vendorsRepo.findById(vendorId, tx);
      if (!current) throw Errors.notFound('Vendor', vendorId);
      const statusReason = status === 'APPROVED' ? null : (reason ?? null);
      if (current.status === status && statusReason === (current.statusReason ?? null)) return;
      await this.vendorsRepo.update(
        vendorId,
        {
          status,
          statusReason,
          ...(status === 'APPROVED' && !current.approvedAt ? { approvedAt: new Date() } : {}),
        },
        tx,
      );
      await this.audit.record(
        {
          actor: { type: 'USER', id: admin.id },
          action: 'vendor.status_changed',
          entityType: 'vendor',
          entityId: vendorId,
          metadata: { from: current.status, to: status, ...(reason ? { reason } : {}) },
        },
        tx,
      );
    });
    return this.vendors.getAny(vendorId);
  }

  async stats(): Promise<AdminStatsDto> {
    const [vendorRows, stationRow, connectorRow, userRows, reviewRow, issueRow] = await Promise.all([
      this.db
        .select({ status: vendors.status, n: sql<number>`count(*)::int` })
        .from(vendors)
        .groupBy(vendors.status),
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          published: sql<number>`(count(*) FILTER (WHERE ${stations.isPublished}))::int`,
        })
        .from(stations),
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          available: sql<number>`(count(*) FILTER (WHERE ${connectors.status} = 'AVAILABLE'))::int`,
        })
        .from(connectors),
      this.db
        .select({ role: users.role, n: sql<number>`count(*)::int` })
        .from(users)
        .where(sql`${users.deletedAt} IS NULL`)
        .groupBy(users.role),
      this.db.select({ n: sql<number>`count(*)::int` }).from(reviews),
      this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(issues)
        .where(sql`${issues.status} <> 'RESOLVED'`),
    ]);
    const vendorCounts = Object.fromEntries(VENDOR_STATUSES.map((s) => [s, 0])) as Record<VendorStatus, number>;
    for (const r of vendorRows) vendorCounts[r.status] = r.n;
    const roles = Object.fromEntries(userRows.map((r) => [r.role, r.n]));
    return {
      vendors: vendorCounts,
      stations: stationRow[0]?.total ?? 0,
      publishedStations: stationRow[0]?.published ?? 0,
      connectors: connectorRow[0]?.total ?? 0,
      availableConnectors: connectorRow[0]?.available ?? 0,
      drivers: roles.DRIVER ?? 0,
      vendorAdmins: roles.VENDOR_ADMIN ?? 0,
      reviews: reviewRow[0]?.n ?? 0,
      openIssues: issueRow[0]?.n ?? 0,
    };
  }

  async auditLog(
    page: number,
    pageSize: number,
    entityType?: string,
    entityId?: string,
  ): Promise<Paginated<AuditLogEntry>> {
    const { items, total } = await this.audit.list({ page, pageSize, entityType, entityId });
    return { items, page, pageSize, total, hasMore: (page - 1) * pageSize + items.length < total };
  }
}

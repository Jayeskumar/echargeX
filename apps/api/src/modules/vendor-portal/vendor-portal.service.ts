import {
  DEFAULT_CURRENCY,
  isDcConnector,
  summarizeAvailability,
  type Vendor,
  type VendorDashboard,
} from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { AuditService } from '../audit/audit.service';
import { FeedbackService } from '../feedback/feedback.service';
import { StationsService } from '../stations/stations.service';
import { round } from '../stations/stations.mapper';
import { type UpdateVendorRequestShape } from '../vendors/dto/vendor.types';
import { VendorsRepository } from '../vendors/vendors.repository';
import { VendorsService } from '../vendors/vendors.service';
import { synthesizeWeeklyMetrics } from './dashboard-metrics';

@Injectable()
export class VendorPortalService {
  constructor(
    private readonly vendorsRepo: VendorsRepository,
    private readonly vendors: VendorsService,
    private readonly stations: StationsService,
    private readonly feedback: FeedbackService,
    private readonly audit: AuditService,
  ) {}

  getProfile(vendorId: string): Promise<Vendor> {
    return this.vendors.getAny(vendorId);
  }

  /** Editing a REJECTED vendor's profile re-submits it for review (→ PENDING). */
  async updateProfile(user: AuthUser, vendorId: string, patch: UpdateVendorRequestShape): Promise<Vendor> {
    const current = await this.vendorsRepo.findById(vendorId);
    if (!current) throw Errors.notFound('Vendor', vendorId);
    if (patch.taxId && patch.taxId !== current.taxId && (await this.vendorsRepo.taxIdExists(patch.taxId, vendorId))) {
      throw Errors.conflict('A vendor with this tax id is already registered');
    }
    const values: Record<string, unknown> = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    );
    if (values.address) values.address = { ...patch.address!, country: patch.address!.country.toUpperCase() };
    const resubmitted = current.status === 'REJECTED' && Object.keys(values).length > 0;
    if (resubmitted) Object.assign(values, { status: 'PENDING', statusReason: null });
    if (Object.keys(values).length) {
      await this.vendorsRepo.update(vendorId, values);
      await this.audit.record({
        actor: { type: 'USER', id: user.id },
        action: resubmitted ? 'vendor.status_changed' : 'vendor.profile_updated',
        entityType: 'vendor',
        entityId: vendorId,
        metadata: {
          fields: Object.keys(patch).filter((k) => patch[k as keyof UpdateVendorRequestShape] !== undefined),
          ...(resubmitted ? { from: 'REJECTED', to: 'PENDING' } : {}),
        },
      });
    }
    return this.vendors.getAny(vendorId);
  }

  async dashboard(vendorId: string, now: Date = new Date()): Promise<VendorDashboard> {
    const [vendor, stations, openIssues] = await Promise.all([
      this.vendorsRepo.findById(vendorId),
      this.stations.listForVendor(vendorId),
      this.feedback.countOpenIssues(vendorId),
    ]);
    if (!vendor) throw Errors.notFound('Vendor', vendorId);
    const allConnectors = stations.flatMap((s) => s.connectors);
    const availability = summarizeAvailability(allConnectors);
    const published = stations.filter((s) => s.isPublished).flatMap((s) => s.connectors);
    const currencyCounts = new Map<string, number>();
    for (const c of allConnectors)
      currencyCounts.set(c.tariff.currency, (currencyCounts.get(c.tariff.currency) ?? 0) + 1);
    const currency = [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? DEFAULT_CURRENCY;
    const metrics = synthesizeWeeklyMetrics(
      vendorId,
      published.map((c) => ({
        maxPowerKw: c.maxPowerKw,
        pricePerKwh: c.tariff.pricePerKwh,
        isDc: c.powerType === 'DC' || isDcConnector(c.type),
      })),
      now,
    );
    return {
      vendorId,
      totals: {
        stations: stations.length,
        publishedStations: stations.filter((s) => s.isPublished).length,
        connectors: availability.total,
        available: availability.available,
        occupied: availability.occupied,
        outOfService: availability.outOfService,
      },
      rating: { average: round(vendor.ratingAvg, 1), count: vendor.ratingCount },
      utilizationPct: metrics.utilizationPct,
      openIssues,
      sessionsLast7Days: metrics.sessionsLast7Days,
      energyKwhLast7Days: metrics.energyKwhLast7Days,
      revenueLast7Days: metrics.revenueLast7Days,
      currency,
    };
  }
}

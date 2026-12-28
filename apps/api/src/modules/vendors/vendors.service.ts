import { type Vendor, type VendorStatus } from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/app.exception';
import { type VendorRow } from '../../database/schema';
import { toVendor } from './vendors.mapper';
import { VendorsRepository } from './vendors.repository';

@Injectable()
export class VendorsService {
  constructor(private readonly vendors: VendorsRepository) {}

  /** Public directory: APPROVED vendors only, station counts = published stations. */
  async listPublic(): Promise<Vendor[]> {
    return this.present(await this.vendors.list(['APPROVED']), true);
  }

  async getPublic(id: string): Promise<Vendor> {
    const row = await this.vendors.findById(id);
    if (!row || row.status !== 'APPROVED') throw Errors.notFound('Vendor', id);
    const [v] = await this.present([row], true);
    return v!;
  }

  /** Owner / admin view: any status, station counts include drafts. */
  async getAny(id: string): Promise<Vendor> {
    const row = await this.vendors.findById(id);
    if (!row) throw Errors.notFound('Vendor', id);
    const [v] = await this.present([row], false);
    return v!;
  }

  async listAll(status?: VendorStatus): Promise<Vendor[]> {
    return this.present(await this.vendors.list(status ? [status] : undefined), false);
  }

  /** Public views (`publishedOnly`) count published stations and hide the commission terms; serviceCount = published services. */
  async present(rows: VendorRow[], publishedOnly: boolean): Promise<Vendor[]> {
    const ids = rows.map((r) => r.id);
    const [counts, services] = await Promise.all([
      this.vendors.stationCounts(ids, publishedOnly),
      this.vendors.serviceCounts(ids, true),
    ]);
    return rows.map((r) => {
      const v = toVendor(r, counts.get(r.id) ?? 0, services.get(r.id) ?? 0);
      if (!publishedOnly) return v;
      const {
        commissionPlan: _plan,
        commissionRateOverridePct: _rate,
        commissionPlanChangedAt: _changedAt,
        ...pub
      } = v;
      return pub;
    });
  }
}

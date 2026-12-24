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

  async present(rows: VendorRow[], publishedOnly: boolean): Promise<Vendor[]> {
    const counts = await this.vendors.stationCounts(
      rows.map((r) => r.id),
      publishedOnly,
    );
    return rows.map((r) => toVendor(r, counts.get(r.id) ?? 0));
  }
}

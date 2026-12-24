import {
  type GeoPoint,
  type Paginated,
  type Station,
  type StationSearchQuery,
  type StationSearchResult,
} from '@echargex/shared';
import { Injectable } from '@nestjs/common';
import { Errors } from '../../common/errors/app.exception';
import { type Executor } from '../../database/database.types';
import { normalizeSearchQuery } from './search-params';
import { groupConnectors, toSearchResult, toStation } from './stations.mapper';
import { StationsRepository } from './stations.repository';

/** Read side of the station catalogue (driver search & details, vendor listings). */
@Injectable()
export class StationsService {
  constructor(private readonly repo: StationsRepository) {}

  async search(query: StationSearchQuery): Promise<Paginated<StationSearchResult>> {
    const q = normalizeSearchQuery(query);
    const { rows, total } = await this.repo.search(q);
    const byStation = groupConnectors(await this.repo.findConnectors(rows.map((r) => r.id)));
    const items = rows.map((r) => toSearchResult(r, byStation.get(r.id) ?? []));
    return {
      items,
      page: q.page,
      pageSize: q.pageSize,
      total,
      hasMore: (q.page - 1) * q.pageSize + items.length < total,
    };
  }

  /** Publicly visible station (published + vendor APPROVED) or 404. */
  async getPublic(id: string, center?: GeoPoint): Promise<StationSearchResult> {
    const [result] = await this.getManyPublic([id], center);
    if (!result) throw Errors.notFound('Station', id);
    return result;
  }

  /** Publicly visible stations in the order of `ids` (missing / hidden ones are skipped). */
  async getManyPublic(ids: string[], center?: GeoPoint): Promise<StationSearchResult[]> {
    const records = await this.repo.findRecords(ids, { publicOnly: true, center });
    const byStation = groupConnectors(await this.repo.findConnectors(records.map((r) => r.id)));
    const byId = new Map(records.map((r) => [r.id, toSearchResult(r, byStation.get(r.id) ?? [])]));
    return ids.map((id) => byId.get(id)).filter((s): s is StationSearchResult => !!s);
  }

  async listForVendor(vendorId: string): Promise<Station[]> {
    const records = await this.repo.listByVendor(vendorId);
    const byStation = groupConnectors(await this.repo.findConnectors(records.map((r) => r.id)));
    return records.map((r) => toStation(r, byStation.get(r.id) ?? []));
  }

  async listForVendorPage(vendorId: string, page: number, pageSize: number): Promise<Paginated<Station>> {
    const [records, total] = await Promise.all([
      this.repo.listByVendor(vendorId, { limit: pageSize, offset: (page - 1) * pageSize }),
      this.repo.countByVendor(vendorId),
    ]);
    const byStation = groupConnectors(await this.repo.findConnectors(records.map((r) => r.id)));
    const items = records.map((r) => toStation(r, byStation.get(r.id) ?? []));
    return { items, page, pageSize, total, hasMore: (page - 1) * pageSize + items.length < total };
  }

  /** Any station owned by `vendorId` (drafts included) or 404 — never leaks other vendors' data. */
  async getForVendor(vendorId: string, id: string, executor?: Executor): Promise<Station> {
    const [rec] = await this.repo.findRecords([id], { publicOnly: false, vendorId }, executor);
    if (!rec) throw Errors.notFound('Station', id);
    const byStation = groupConnectors(await this.repo.findConnectors([rec.id], executor));
    return toStation(rec, byStation.get(rec.id) ?? []);
  }
}

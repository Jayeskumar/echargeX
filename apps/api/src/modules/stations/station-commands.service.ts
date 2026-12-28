import {
  type Connector,
  type ConnectorStatus,
  type Station,
  type StationInput,
  type VendorStatus,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { Errors, type FieldError } from '../../common/errors/app.exception';
import { AppConfigService } from '../../config/app-config.service';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { type ConnectorRow } from '../../database/schema';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { evsePrefix, generateEvseIds } from './evse';
import { toConnector } from './stations.mapper';
import { type ConnectorInsert, type StationInsert, StationsRepository } from './stations.repository';
import { StationsService } from './stations.service';
import { recomputeVendorRating } from '../vendors/vendor-rating';

/** The vendor on whose behalf a write happens. */
export interface VendorContext {
  id: string;
  status: VendorStatus;
  ocpiPartyId?: string | null;
}

export interface StatusUpdateResult {
  connector: Connector;
  /** false when the update was older than the stored status and therefore ignored. */
  applied: boolean;
}

const MAX_CLOCK_SKEW_MS = 5 * 60_000;
/** Initial status of newly created connectors when the input does not specify one. */
export const DEFAULT_NEW_CONNECTOR_STATUS: ConnectorStatus = 'AVAILABLE';

export function toStationValues(input: StationInput, timeZone: string): Omit<StationInsert, 'vendorId'> {
  return {
    name: input.name,
    description: input.description ?? null,
    addressLine1: input.address.line1,
    addressLine2: input.address.line2 ?? null,
    city: input.address.city,
    state: input.address.state,
    postalCode: input.address.postalCode,
    country: input.address.country.toUpperCase(),
    lat: input.location.lat,
    lng: input.location.lng,
    timeZone,
    openingHours: input.openingHours.twentyFourSeven
      ? { twentyFourSeven: true }
      : { twentyFourSeven: false, periods: input.openingHours.periods ?? [] },
    amenities: [...new Set(input.amenities)],
    accessType: input.accessType,
    parkingFee: input.parkingFee,
    parkingNotes: input.parkingNotes ?? null,
    phone: input.phone ?? null,
    photos: input.photos,
    isPublished: input.isPublished,
  };
}

type ConnectorFields = Omit<ConnectorInsert, 'stationId' | 'evseId' | 'id'>;

function toConnectorFields(c: StationInput['connectors'][number], position: number): ConnectorFields {
  return {
    type: c.type,
    powerType: c.powerType,
    maxPowerKw: c.maxPowerKw,
    currency: c.tariff.currency.toUpperCase(),
    pricePerKwh: c.tariff.pricePerKwh,
    pricePerMinute: c.tariff.pricePerMinute ?? null,
    sessionFee: c.tariff.sessionFee ?? null,
    idleFeePerMinute: c.tariff.idleFeePerMinute ?? null,
    position,
  };
}

/** Write side of the station catalogue: vendor portal + integration API. */
@Injectable()
export class StationCommandsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly repo: StationsRepository,
    private readonly stations: StationsService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  /** PENDING vendors may maintain unpublished drafts only; publishing needs approval. */
  private assertCanPublish(vendor: VendorContext, input: StationInput): void {
    if (input.isPublished && vendor.status !== 'APPROVED') throw Errors.vendorNotApproved(vendor.status);
  }

  private assertUniqueEvseIds(input: StationInput): void {
    const seen = new Map<string, number>();
    const errors: FieldError[] = [];
    input.connectors.forEach((c, i) => {
      if (!c.evseId) return;
      if (seen.has(c.evseId))
        errors.push({ field: `connectors.${i}.evseId`, message: 'evseId must be unique within the station' });
      seen.set(c.evseId, i);
    });
    if (errors.length) throw Errors.validation('Request validation failed', errors);
  }

  private async assertEvseIdsFree(tx: Executor, input: StationInput, allowedConnectorIds: Set<string>): Promise<void> {
    const requested = input.connectors.map((c) => c.evseId).filter((e): e is string => !!e);
    const clashes = (await this.repo.evseIdsInUse(requested, tx)).filter((r) => !allowedConnectorIds.has(r.id));
    if (clashes.length)
      throw Errors.conflict(`EVSE id(s) already registered: ${clashes.map((c) => c.evseId).join(', ')}`);
  }

  async create(vendor: VendorContext, input: StationInput, actor: AuditActor): Promise<Station> {
    this.assertCanPublish(vendor, input);
    this.assertUniqueEvseIds(input);
    const stationId = await this.db.transaction(async (tx) => {
      await this.assertEvseIdsFree(tx, input, new Set());
      const id = await this.repo.insertStation(tx, {
        ...toStationValues(input, this.config.get('DEFAULT_STATION_TIMEZONE')),
        vendorId: vendor.id,
      });
      const taken = new Set(input.connectors.map((c) => c.evseId).filter((e): e is string => !!e));
      const generated = generateEvseIds(
        evsePrefix(vendor.ocpiPartyId, input.address.country),
        id,
        input.connectors.filter((c) => !c.evseId).length,
        taken,
      );
      const now = new Date();
      await this.repo.insertConnectors(
        tx,
        input.connectors.map((c, i) => ({
          ...toConnectorFields(c, i),
          stationId: id,
          evseId: c.evseId ?? generated.shift()!,
          status: c.status ?? DEFAULT_NEW_CONNECTOR_STATUS,
          lastStatusAt: now,
        })),
      );
      await this.audit.record(
        {
          actor,
          action: 'station.created',
          entityType: 'station',
          entityId: id,
          metadata: { vendorId: vendor.id, name: input.name },
        },
        tx,
      );
      return id;
    });
    return this.stations.getForVendor(vendor.id, stationId);
  }

  /**
   * Full replacement (PUT): connectors with `id` are updated (their `status` is ignored), without `id`
   * created (initial status defaults to AVAILABLE), omitted ones deleted.
   */
  async replace(vendor: VendorContext, stationId: string, input: StationInput, actor: AuditActor): Promise<Station> {
    this.assertCanPublish(vendor, input);
    this.assertUniqueEvseIds(input);
    await this.db.transaction(async (tx) => {
      const owner = await this.repo.findOwner(stationId, tx);
      if (!owner || owner.vendorId !== vendor.id) throw Errors.notFound('Station', stationId);

      const existing = await this.repo.findConnectors([stationId], tx);
      const existingById = new Map(existing.map((c) => [c.id, c]));
      const unknown: FieldError[] = [];
      input.connectors.forEach((c, i) => {
        if (c.id && !existingById.has(c.id))
          unknown.push({ field: `connectors.${i}.id`, message: 'connector does not belong to this station' });
      });
      if (unknown.length) throw Errors.validation('Request validation failed', unknown);

      const keptIds = new Set(input.connectors.map((c) => c.id).filter((id): id is string => !!id));
      await this.assertEvseIdsFree(tx, input, new Set(existing.map((c) => c.id)));
      await this.repo.deleteConnectors(
        tx,
        existing.filter((c) => !keptIds.has(c.id)).map((c) => c.id),
      );

      const { timeZone: _tz, ...values } = toStationValues(input, this.config.get('DEFAULT_STATION_TIMEZONE'));
      await this.repo.updateStation(tx, stationId, values);

      const taken = new Set<string>([
        ...existing.filter((c) => keptIds.has(c.id)).map((c) => c.evseId),
        ...input.connectors.map((c) => c.evseId).filter((e): e is string => !!e),
      ]);
      const toGenerate = input.connectors.filter((c) => !c.id && !c.evseId).length;
      const generated = generateEvseIds(
        evsePrefix(vendor.ocpiPartyId, input.address.country),
        stationId,
        toGenerate,
        taken,
      );
      const now = new Date();
      const inserts: ConnectorInsert[] = [];

      for (const [i, c] of input.connectors.entries()) {
        const fields = toConnectorFields(c, i);
        const current = c.id ? existingById.get(c.id) : undefined;
        if (current) {
          // Live status is owned by the status endpoints; a (possibly stale) edit form never overwrites it.
          await this.repo.updateConnector(tx, current.id, { ...fields, evseId: c.evseId ?? current.evseId });
        } else {
          inserts.push({
            ...fields,
            stationId,
            evseId: c.evseId ?? generated.shift()!,
            status: c.status ?? DEFAULT_NEW_CONNECTOR_STATUS,
            lastStatusAt: now,
          });
        }
      }
      await this.repo.insertConnectors(tx, inserts);
      await this.audit.record(
        {
          actor,
          action: 'station.updated',
          entityType: 'station',
          entityId: stationId,
          metadata: { vendorId: vendor.id, isPublished: input.isPublished },
        },
        tx,
      );
      // (Un)publishing moves the station's reviews in or out of the vendor's overall rating.
      await recomputeVendorRating(tx, vendor.id);
    });
    return this.stations.getForVendor(vendor.id, stationId);
  }

  async delete(vendor: VendorContext, stationId: string, actor: AuditActor): Promise<void> {
    await this.db.transaction(async (tx) => {
      const owner = await this.repo.findOwner(stationId, tx);
      if (!owner || owner.vendorId !== vendor.id) throw Errors.notFound('Station', stationId);
      await this.repo.deleteStation(tx, stationId);
      await this.audit.record(
        {
          actor,
          action: 'station.deleted',
          entityType: 'station',
          entityId: stationId,
          metadata: { vendorId: vendor.id },
        },
        tx,
      );
      await recomputeVendorRating(tx, vendor.id);
    });
  }

  /** Vendor-portal status change for a connector of one of the vendor's stations. */
  async setConnectorStatus(
    vendorId: string,
    stationId: string,
    connectorId: string,
    status: ConnectorStatus,
  ): Promise<Connector> {
    return this.db.transaction(async (tx) => {
      const current = await this.repo.findVendorConnector(vendorId, { id: connectorId, stationId }, tx);
      if (!current) throw Errors.notFound('Connector', connectorId);
      return toConnector(await this.repo.setConnectorStatus(tx, current.id, status, new Date(), 'VENDOR_PORTAL'));
    });
  }

  /**
   * Integration (OCPI-style) status push by EVSE id. Updates carrying a source `observedAt` older
   * than the stored status are acknowledged but ignored (out-of-order delivery protection).
   */
  async pushConnectorStatus(
    vendorId: string,
    evseId: string,
    status: ConnectorStatus,
    observedAt?: string,
  ): Promise<StatusUpdateResult> {
    return this.db.transaction(async (tx) => {
      const current = await this.repo.findVendorConnector(vendorId, { evseId }, tx);
      if (!current) throw Errors.notFound('EVSE', evseId);
      return this.applyPushed(tx, current, status, observedAt);
    });
  }

  async pushConnectorStatusBatch(
    vendorId: string,
    updates: { evseId: string; status: ConnectorStatus; observedAt?: string }[],
  ): Promise<{ updated: number; ignored: number; notFound: string[] }> {
    return this.db.transaction(async (tx) => {
      const rows = await this.repo.findVendorConnectorsByEvse(vendorId, [...new Set(updates.map((u) => u.evseId))], tx);
      const byEvse = new Map(rows.map((r) => [r.evseId, r]));
      let updated = 0;
      let ignored = 0;
      const notFound: string[] = [];
      for (const u of updates) {
        const current = byEvse.get(u.evseId);
        if (!current) {
          notFound.push(u.evseId);
          continue;
        }
        const res = await this.applyPushed(tx, current, u.status, u.observedAt);
        if (res.applied) {
          updated++;
          byEvse.set(u.evseId, { ...current, status: u.status, lastStatusAt: new Date(res.connector.lastStatusAt) });
        } else ignored++;
      }
      return { updated, ignored, notFound: [...new Set(notFound)] };
    });
  }

  private async applyPushed(
    tx: Executor,
    current: ConnectorRow,
    status: ConnectorStatus,
    timestamp?: string,
  ): Promise<StatusUpdateResult> {
    const now = Date.now();
    let at = timestamp ? new Date(timestamp).getTime() : now;
    if (Number.isNaN(at) || at > now + MAX_CLOCK_SKEW_MS) at = now;
    if (timestamp && at < current.lastStatusAt.getTime()) return { connector: toConnector(current), applied: false };
    const row = await this.repo.setConnectorStatus(tx, current.id, status, new Date(Math.min(at, now)), 'INTEGRATION');
    return { connector: toConnector(row), applied: true };
  }
}

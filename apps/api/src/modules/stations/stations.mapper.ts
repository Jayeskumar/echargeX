import {
  maxPowerKw,
  minPricePerKwh,
  summarizeAvailability,
  type AccessType,
  type Amenity,
  type Connector,
  type OpeningHours,
  type Station,
  type StationSearchResult,
  type Tariff,
} from '@echargex/shared';
import { type ConnectorRow } from '../../database/schema';

/** Station row joined with its vendor's display name (repository read model). */
export interface StationRecord {
  id: string;
  vendorId: string;
  vendorName: string;
  name: string;
  description: string | null;
  addressLine1: string;
  addressLine2: string | null;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  lat: number;
  lng: number;
  timeZone: string;
  openingHours: OpeningHours;
  amenities: Amenity[];
  accessType: AccessType;
  parkingFee: boolean;
  parkingNotes: string | null;
  phone: string | null;
  photos: string[];
  ratingAvg: number;
  ratingCount: number;
  isPublished: boolean;
  isVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface StationSearchRecord extends StationRecord {
  distanceKm: number;
  isOpenNow: boolean;
}

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);
export const round = (v: number, decimals: number): number => {
  const f = 10 ** decimals;
  return Math.round(v * f) / f;
};

export function toTariff(
  row: Pick<ConnectorRow, 'currency' | 'pricePerKwh' | 'pricePerMinute' | 'sessionFee' | 'idleFeePerMinute'>,
): Tariff {
  const tariff: Tariff = { currency: row.currency, pricePerKwh: Number(row.pricePerKwh) };
  if (row.pricePerMinute !== null) tariff.pricePerMinute = Number(row.pricePerMinute);
  if (row.sessionFee !== null) tariff.sessionFee = Number(row.sessionFee);
  if (row.idleFeePerMinute !== null) tariff.idleFeePerMinute = Number(row.idleFeePerMinute);
  return tariff;
}

export function toConnector(row: ConnectorRow): Connector {
  return {
    id: row.id,
    stationId: row.stationId,
    evseId: row.evseId,
    type: row.type,
    powerType: row.powerType,
    maxPowerKw: Number(row.maxPowerKw),
    status: row.status,
    tariff: toTariff(row),
    lastStatusAt: row.lastStatusAt.toISOString(),
  };
}

export function toStation(rec: StationRecord, connectors: Connector[]): Station {
  return {
    id: rec.id,
    vendorId: rec.vendorId,
    vendorName: rec.vendorName,
    name: rec.name,
    description: opt(rec.description),
    address: {
      line1: rec.addressLine1,
      line2: opt(rec.addressLine2),
      city: rec.city,
      state: rec.state,
      postalCode: rec.postalCode,
      country: rec.country,
    },
    location: { lat: rec.lat, lng: rec.lng },
    openingHours: rec.openingHours,
    amenities: rec.amenities,
    accessType: rec.accessType,
    parkingFee: rec.parkingFee,
    parkingNotes: opt(rec.parkingNotes),
    phone: opt(rec.phone),
    photos: rec.photos,
    connectors,
    rating: { average: round(rec.ratingAvg, 1), count: rec.ratingCount },
    isPublished: rec.isPublished,
    isVerified: rec.isVerified,
    createdAt: rec.createdAt.toISOString(),
    updatedAt: rec.updatedAt.toISOString(),
  };
}

export function toSearchResult(rec: StationSearchRecord, connectors: Connector[]): StationSearchResult {
  const station = toStation(rec, connectors);
  const cheapest = minPricePerKwh(station);
  return {
    ...station,
    distanceKm: round(rec.distanceKm, 2),
    availability: summarizeAvailability(connectors),
    maxPowerKw: maxPowerKw(station),
    minPricePerKwh: cheapest?.price ?? null,
    currency: cheapest?.currency ?? null,
    isOpenNow: rec.isOpenNow,
  };
}

/** Groups connector rows by station id preserving the repository's ordering. */
export function groupConnectors(rows: ConnectorRow[]): Map<string, Connector[]> {
  const map = new Map<string, Connector[]>();
  for (const row of rows) {
    const list = map.get(row.stationId) ?? [];
    list.push(toConnector(row));
    map.set(row.stationId, list);
  }
  return map;
}

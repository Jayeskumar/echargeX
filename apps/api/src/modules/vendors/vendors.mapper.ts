import { type Vendor } from '@echargex/shared';
import { type VendorRow } from '../../database/schema';
import { round } from '../stations/stations.mapper';

export function toVendor(row: VendorRow, stationCount: number, serviceCount?: number): Vendor {
  return {
    id: row.id,
    name: row.name,
    legalName: row.legalName,
    taxId: row.taxId,
    website: row.website ?? undefined,
    supportEmail: row.supportEmail,
    supportPhone: row.supportPhone,
    brandColor: row.brandColor,
    logoUrl: row.logoUrl ?? undefined,
    address: row.address,
    status: row.status,
    statusReason: row.statusReason ?? undefined,
    ocpiPartyId: row.ocpiPartyId ?? undefined,
    stationCount,
    rating: { average: round(row.ratingAvg, 1), count: row.ratingCount },
    categories: row.categories,
    commissionPlan: row.commissionPlan,
    commissionRateOverridePct: row.commissionRateOverridePct ?? null,
    ...(row.commissionPlanChangedAt ? { commissionPlanChangedAt: row.commissionPlanChangedAt.toISOString() } : {}),
    ...(serviceCount === undefined ? {} : { serviceCount }),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Derives a 3-letter OCPI party code from a brand name, e.g. "VoltGrid Energy" → "VGE". */
export function partyCodeCandidates(name: string): string[] {
  const letters = name.toUpperCase().replace(/[^A-Z0-9 ]/g, ' ');
  const words = letters.split(/\s+/).filter(Boolean);
  const compact = words.join('');
  const out = new Set<string>();
  const initials = words.map((w) => w[0]).join('');
  if (initials.length >= 3) out.add(initials.slice(0, 3));
  if (compact.length >= 3) {
    out.add(compact.slice(0, 3));
    out.add(`${compact[0]}${compact[Math.floor(compact.length / 2)]}${compact[compact.length - 1]}`);
  }
  const base = (compact + 'XXX').slice(0, 2);
  for (let i = 0; i < 36; i++) out.add(`${base}${i.toString(36).toUpperCase()}`);
  return [...out].filter((c) => /^[A-Z0-9]{3}$/.test(c));
}

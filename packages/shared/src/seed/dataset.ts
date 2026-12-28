/**
 * Deterministic synthetic dataset for demo mode, the API seed script and tests.
 * Same seed + same `now` → byte-identical output. Zero runtime dependencies.
 */
import type {
  AccessType,
  Amenity,
  Connector,
  ConnectorStatus,
  ConnectorType,
  GeoPoint,
  OpeningHours,
  OpeningPeriod,
  PowerType,
  Review,
  Station,
  Tariff,
  User,
  Vendor,
} from '../domain';
import { offsetPoint } from '../geo';
import { hashString, mulberry32, uuidV4 } from '../ids';
import type { SeedDataset, SeedOptions } from './index';
import { DEMO_PASSWORD } from './password';
import { FREE_PLACE_KEYS, OFFLINE_PLACE_KEYS, PLACES, type PlaceSeed, type VenueType } from './places';
import {
  DESCRIPTIONS,
  NEGATIVE_COMMENTS,
  NEUTRAL_COMMENTS,
  POSITIVE_COMMENTS,
  REVIEWER_NAMES,
  VENDOR_REPLIES_NEGATIVE,
  VENDOR_REPLIES_POSITIVE,
} from './text';
import { fakeGstin, VENDOR_SEEDS, type VendorSeed } from './vendors';
import { buildCommerceSeed, chargingPartnerFields } from './commerce';
import { CHARGING_PLANS, PARTNER_SEEDS } from './partners';
import { buildPayoutAccounts } from './payout-accounts';

const DAY_MS = 86_400_000;
const MIN_MS = 60_000;
const PHOTO_COUNT = 12;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  float(): number {
    return this.next();
  }
  /** Inclusive integer range. */
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)] as T;
  }
  /** `n` distinct items (order randomised). */
  sample<T>(items: readonly T[], n: number): T[] {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j] as T, copy[i] as T];
    }
    return copy.slice(0, Math.min(n, copy.length));
  }
}

/** Stable UUID derived from (seed, namespace, key) — independent of generation order. */
export function stableId(seed: number, namespace: string, key: string): string {
  return uuidV4(mulberry32(hashString(`${seed}:${namespace}:${key}`)));
}

const iso = (ms: number): string => new Date(ms).toISOString();
const round1 = (n: number): number => Math.round(n * 10) / 10;
const roundHalf = (n: number): number => Math.round(n * 2) / 2;
const round2 = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Connectors & tariffs
// ---------------------------------------------------------------------------

interface Slot {
  type: ConnectorType;
  kw: number;
}

function powerTypeFor(type: ConnectorType, kw: number): PowerType {
  switch (type) {
    case 'TYPE2':
      return kw > 7.4 ? 'AC_3_PHASE' : 'AC_1_PHASE';
    case 'TYPE1':
    case 'BHARAT_AC001':
      return 'AC_1_PHASE';
    case 'NACS':
      return kw > 20 ? 'DC' : 'AC_1_PHASE';
    default:
      return 'DC';
  }
}

function slotsFor(venue: VenueType, rng: Rng): Slot[] {
  const slots: Slot[] = [];
  const add = (type: ConnectorType, kw: number | readonly number[], n = 1) => {
    for (let i = 0; i < n; i++) slots.push({ type, kw: typeof kw === 'number' ? kw : rng.pick(kw) });
  };
  switch (venue) {
    case 'MALL':
      add('TYPE2', rng.pick([7.4, 11, 22]), rng.int(2, 4));
      add('CCS2', rng.pick([30, 60]), rng.int(1, 2));
      if (rng.chance(0.2)) add('CHADEMO', 50);
      break;
    case 'TECH_PARK':
      add('TYPE2', rng.pick([7.4, 11]), rng.int(2, 4));
      if (rng.chance(0.4)) add('BHARAT_AC001', 3.3, rng.int(1, 2));
      if (rng.chance(0.6)) add('CCS2', rng.pick([30, 50]));
      if (rng.chance(0.25)) add('BHARAT_DC001', 15);
      break;
    case 'HOTEL':
      add('TYPE2', rng.pick([7.4, 22]), 2);
      if (rng.chance(0.5)) add('CCS2', rng.pick([30, 60]));
      break;
    case 'FUEL':
      add('CCS2', rng.pick([30, 50, 60]), rng.int(1, 2));
      if (rng.chance(0.5)) add('BHARAT_DC001', 15);
      if (rng.chance(0.5)) add('TYPE2', rng.pick([7.4, 22]));
      break;
    case 'HIGHWAY':
      add('CCS2', [60, 120, 150, 240], rng.int(2, 3));
      if (rng.chance(0.5)) add('CHADEMO', 50);
      if (rng.chance(0.6)) add('TYPE2', 22);
      break;
    case 'AIRPORT':
      add('CCS2', rng.pick([60, 120]), 2);
      add('TYPE2', rng.pick([7.4, 22]), rng.int(2, 3));
      break;
    case 'HUB':
      add('CCS2', [60, 120, 150, 240], rng.int(2, 4));
      if (rng.chance(0.5)) add('CHADEMO', 50);
      add('TYPE2', 22, rng.int(1, 2));
      if (rng.chance(0.2)) add('BHARAT_DC001', 15);
      break;
    case 'RESTAURANT':
      add('TYPE2', rng.pick([7.4, 11]), rng.int(1, 2));
      if (rng.chance(0.4)) add('CCS2', 30);
      break;
    case 'OFFICE':
      add('TYPE2', rng.pick([7.4, 11]), rng.int(2, 3));
      if (rng.chance(0.4)) add('BHARAT_DC001', 15);
      if (rng.chance(0.3)) add('BHARAT_AC001', 3.3);
      break;
    case 'RESIDENTIAL':
      add('BHARAT_AC001', 3.3, rng.int(1, 2));
      add('TYPE2', 7.4, rng.int(1, 2));
      if (rng.chance(0.3)) add('BHARAT_DC001', 15);
      break;
    case 'METRO':
      add('BHARAT_DC001', 15);
      add('TYPE2', rng.pick([7.4, 11]), rng.int(1, 2));
      if (rng.chance(0.6)) add('CCS2', 30);
      break;
    case 'HOSPITAL':
      add('TYPE2', 7.4, 2);
      add('CCS2', 50);
      break;
  }
  return slots;
}

/** Special-case hardware so rare connector standards are represented. */
const EXTRA_SLOTS: Record<string, Slot[]> = {
  'blr-kia-p4': [{ type: 'NACS', kw: 250 }],
  'del-aerocity': [{ type: 'CCS1', kw: 50 }],
  'bom-bkc': [{ type: 'NACS', kw: 11.5 }],
  'hw-krishnagiri': [{ type: 'GBT_DC', kw: 60 }],
  'hw-behror': [{ type: 'GBT_DC', kw: 120 }],
};

/** Base INR price per kWh by connector type / power (before vendor bias). */
function basePriceInr(slot: Slot, rng: Rng): number {
  const dc = powerTypeFor(slot.type, slot.kw) === 'DC';
  if (!dc) {
    if (slot.type === 'BHARAT_AC001') return 12 + rng.int(0, 2) * 0.5;
    if (slot.kw <= 7.4) return 13 + rng.int(0, 4) * 0.5;
    if (slot.kw <= 11.5) return 14 + rng.int(0, 4) * 0.5;
    return 15 + rng.int(0, 6) * 0.5;
  }
  if (slot.type === 'BHARAT_DC001') return 18 + rng.int(0, 2) * 0.5;
  if (slot.kw <= 60) return 19 + rng.int(0, 6) * 0.5;
  if (slot.kw <= 150) return 22 + rng.int(0, 4) * 0.5;
  return 24 + rng.int(0, 3) * 0.5;
}

interface PricingContext {
  currency: string;
  /** Multiplier from INR to the local currency (1 for INR). */
  factor: number;
  bias: number;
  free: boolean;
  sessionFee?: number;
  idleFee?: number;
  perMinute?: number;
}

function convert(inr: number, ctx: PricingContext): number {
  return ctx.factor === 1 ? roundHalf(inr) : round2(inr * ctx.factor);
}

function tariffFor(slot: Slot, rng: Rng, ctx: PricingContext): Tariff {
  if (ctx.free) return { currency: ctx.currency, pricePerKwh: 0 };
  const dc = powerTypeFor(slot.type, slot.kw) === 'DC';
  const lo = dc ? 18 : 12;
  const hi = dc ? 26 : 18;
  const inr = Math.min(hi, Math.max(lo, basePriceInr(slot, rng) + ctx.bias));
  const tariff: Tariff = { currency: ctx.currency, pricePerKwh: convert(inr, ctx) };
  if (dc && ctx.sessionFee !== undefined) tariff.sessionFee = convert(ctx.sessionFee, ctx);
  if (dc && ctx.idleFee !== undefined) tariff.idleFeePerMinute = convert(ctx.idleFee, ctx);
  if (!dc && ctx.perMinute !== undefined) tariff.pricePerMinute = convert(ctx.perMinute, ctx);
  return tariff;
}

function randomStatus(rng: Rng): ConnectorStatus {
  const r = rng.float();
  if (r < 0.6) return 'AVAILABLE';
  if (r < 0.85) return 'OCCUPIED';
  if (r < 0.9) return 'RESERVED';
  if (r < 0.97) return 'OUT_OF_SERVICE';
  return 'UNKNOWN';
}

function buildConnectors(
  rng: Rng,
  slots: Slot[],
  stationId: string,
  evsePrefix: string,
  seed: number,
  pricing: PricingContext,
  nowMs: number,
  offline: boolean,
): Connector[] {
  const ordered = slots
    .slice(0, 8)
    .sort((a, b) => b.kw - a.kw || a.type.localeCompare(b.type));
  // Same hardware at one site shares a price.
  const priceMemo = new Map<string, Tariff>();
  return ordered.map((slot, i) => {
    const memoKey = `${slot.type}:${slot.kw}`;
    let tariff = priceMemo.get(memoKey);
    if (!tariff) {
      tariff = tariffFor(slot, rng, pricing);
      priceMemo.set(memoKey, tariff);
    }
    const status: ConnectorStatus = offline ? 'OUT_OF_SERVICE' : randomStatus(rng);
    const ageMin = status === 'OUT_OF_SERVICE' ? rng.int(180, 4320) : status === 'UNKNOWN' ? rng.int(720, 2880) : rng.int(1, 240);
    return {
      id: stableId(seed, 'connector', `${stationId}:${i + 1}`),
      stationId,
      evseId: `${evsePrefix}*${i + 1}`,
      type: slot.type,
      powerType: powerTypeFor(slot.type, slot.kw),
      maxPowerKw: slot.kw,
      status,
      tariff: { ...tariff },
      lastStatusAt: iso(nowMs - ageMin * MIN_MS),
    };
  });
}

// ---------------------------------------------------------------------------
// Opening hours, amenities, access
// ---------------------------------------------------------------------------

const ALL_DAYS: OpeningPeriod['weekday'][] = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS: OpeningPeriod['weekday'][] = [1, 2, 3, 4, 5];

const periods = (days: OpeningPeriod['weekday'][], open: string, close: string): OpeningPeriod[] =>
  days.map((weekday) => ({ weekday, open, close }));

const ALWAYS: OpeningHours = { twentyFourSeven: true };

function openingHoursFor(venue: VenueType, rng: Rng): OpeningHours {
  switch (venue) {
    case 'HUB':
    case 'HIGHWAY':
    case 'AIRPORT':
    case 'HOSPITAL':
      return ALWAYS;
    case 'HOTEL':
      return rng.chance(0.9) ? ALWAYS : { twentyFourSeven: false, periods: periods(ALL_DAYS, '06:00', '23:30') };
    case 'FUEL':
      return rng.chance(0.75) ? ALWAYS : { twentyFourSeven: false, periods: periods(ALL_DAYS, '06:00', '23:00') };
    case 'TECH_PARK':
      return rng.chance(0.65)
        ? ALWAYS
        : { twentyFourSeven: false, periods: periods([1, 2, 3, 4, 5, 6], '07:00', '22:00') };
    case 'RESIDENTIAL':
      return rng.chance(0.7) ? ALWAYS : { twentyFourSeven: false, periods: periods(ALL_DAYS, '06:00', '22:00') };
    case 'MALL':
      return {
        twentyFourSeven: false,
        periods: [...periods([1, 2, 3, 4], '10:00', '22:00'), ...periods([5, 6, 0], '10:00', '23:00')].sort(
          (a, b) => a.weekday - b.weekday,
        ),
      };
    case 'RESTAURANT':
      if (rng.chance(0.25)) return ALWAYS;
      // Some late-night food streets run past midnight (exercises overnight periods).
      return rng.chance(0.4)
        ? { twentyFourSeven: false, periods: periods(ALL_DAYS, '07:00', '01:00') }
        : { twentyFourSeven: false, periods: periods(ALL_DAYS, '11:00', '23:30') };
    case 'OFFICE':
      return rng.chance(0.3)
        ? ALWAYS
        : { twentyFourSeven: false, periods: [...periods(WEEKDAYS, '08:00', '20:00'), ...periods([6], '09:00', '14:00')] };
    case 'METRO':
      return { twentyFourSeven: false, periods: periods(ALL_DAYS, '05:30', '23:30') };
  }
}

const AMENITY_BASE: Record<VenueType, { base: Amenity[]; extra: Amenity[] }> = {
  MALL: { base: ['SHOPPING', 'RESTROOM', 'CAFE', 'RESTAURANT', 'ATM', 'COVERED_PARKING', 'WHEELCHAIR_ACCESS'], extra: ['WIFI', 'PLAYGROUND', 'PHARMACY'] },
  TECH_PARK: { base: ['CAFE', 'RESTROOM', 'SECURITY_24X7', 'COVERED_PARKING'], extra: ['WIFI', 'ATM', 'RESTAURANT'] },
  HOTEL: { base: ['HOTEL', 'RESTAURANT', 'RESTROOM', 'WIFI', 'SECURITY_24X7'], extra: ['LOUNGE', 'CAFE', 'WHEELCHAIR_ACCESS'] },
  FUEL: { base: ['RESTROOM', 'SECURITY_24X7'], extra: ['CAFE', 'ATM', 'CAR_WASH'] },
  HIGHWAY: { base: ['RESTROOM', 'RESTAURANT', 'CAFE', 'SECURITY_24X7'], extra: ['ATM', 'PLAYGROUND', 'PHARMACY', 'LOUNGE', 'WHEELCHAIR_ACCESS', 'WIFI'] },
  AIRPORT: { base: ['RESTROOM', 'CAFE', 'COVERED_PARKING', 'SECURITY_24X7', 'WHEELCHAIR_ACCESS'], extra: ['ATM', 'LOUNGE', 'WIFI'] },
  HUB: { base: ['RESTROOM', 'CAFE', 'WIFI', 'SECURITY_24X7'], extra: ['LOUNGE', 'CAR_WASH', 'WHEELCHAIR_ACCESS'] },
  RESTAURANT: { base: ['RESTAURANT', 'RESTROOM'], extra: ['CAFE', 'WIFI'] },
  OFFICE: { base: ['RESTROOM', 'COVERED_PARKING', 'SECURITY_24X7'], extra: ['CAFE', 'ATM'] },
  RESIDENTIAL: { base: ['SECURITY_24X7'], extra: ['PLAYGROUND', 'PHARMACY'] },
  METRO: { base: ['RESTROOM', 'SECURITY_24X7', 'WHEELCHAIR_ACCESS'], extra: ['ATM', 'CAFE'] },
  HOSPITAL: { base: ['PHARMACY', 'RESTROOM', 'CAFE', 'WHEELCHAIR_ACCESS', 'SECURITY_24X7'], extra: ['ATM'] },
};

function amenitiesFor(venue: VenueType, rng: Rng): Amenity[] {
  const { base, extra } = AMENITY_BASE[venue];
  return [...base, ...extra.filter(() => rng.chance(0.45))];
}

function accessFor(venue: VenueType, rng: Rng): AccessType {
  if (venue === 'HOTEL' && rng.chance(0.3)) return 'CUSTOMERS_ONLY';
  if (venue === 'RESTAURANT' && rng.chance(0.15)) return 'CUSTOMERS_ONLY';
  if (venue === 'RESIDENTIAL' && rng.chance(0.2)) return 'RESIDENTS_ONLY';
  return 'PUBLIC';
}

function parkingFor(venue: VenueType, rng: Rng): { parkingFee: boolean; parkingNotes?: string } {
  switch (venue) {
    case 'MALL':
      return { parkingFee: true, parkingNotes: `Mall parking charges apply (₹${rng.pick([30, 40, 50])}/hr); EV bays are marked in green.` };
    case 'AIRPORT':
      return { parkingFee: true, parkingNotes: 'Standard airport parking tariff applies.' };
    case 'METRO':
      return { parkingFee: true, parkingNotes: 'Metro parking fee applies; charging bays near the entry ramp.' };
    case 'TECH_PARK':
      return { parkingFee: false, parkingNotes: 'Free visitor parking; collect a pass at the main gate.' };
    case 'HOTEL':
      return { parkingFee: false, parkingNotes: 'Complimentary parking while charging; valet available.' };
    case 'OFFICE':
      return rng.chance(0.5)
        ? { parkingFee: true, parkingNotes: 'Paid basement parking; first 30 minutes free for EVs.' }
        : { parkingFee: false };
    default:
      return { parkingFee: false };
  }
}

function photosFor(rng: Rng): string[] {
  const n = rng.int(1, 3);
  const all = Array.from({ length: PHOTO_COUNT }, (_, i) => `bundle://station-${String(i + 1).padStart(2, '0')}`);
  return rng.sample(all, n);
}

function pricingFor(rng: Rng, venue: VenueType, bias: number, free: boolean, currency: string, factor: number): PricingContext {
  const ctx: PricingContext = { currency, factor, bias, free };
  if (free) return ctx;
  if (rng.chance(venue === 'HIGHWAY' || venue === 'HUB' ? 0.35 : 0.15)) ctx.sessionFee = rng.pick([10, 15, 20, 25, 30]);
  if (rng.chance(venue === 'HIGHWAY' || venue === 'HUB' || venue === 'MALL' || venue === 'AIRPORT' ? 0.4 : 0.1)) {
    ctx.idleFee = rng.pick([2, 3, 5]);
  }
  if (rng.chance(0.04)) ctx.perMinute = rng.pick([1, 1.5]);
  return ctx;
}

// ---------------------------------------------------------------------------
// Reviews
// ---------------------------------------------------------------------------

function buildReviews(rng: Rng, seed: number, station: Station, quality: number, nowMs: number, count: number): Review[] {
  const names = rng.sample(REVIEWER_NAMES, count);
  const types = Array.from(new Set(station.connectors.map((c) => c.type)));
  const reviews = names.map((userName, i): Review => {
    const raw = Math.round(quality + (rng.float() - 0.55) * 2.6);
    const rating = Math.min(5, Math.max(1, raw)) as Review['rating'];
    const createdMs = nowMs - rng.int(1, 200) * DAY_MS - rng.int(0, 1439) * MIN_MS;
    const review: Review = {
      id: stableId(seed, 'review', `${station.id}:${i}`),
      stationId: station.id,
      userId: stableId(seed, 'reviewer', userName),
      userName,
      rating,
      createdAt: iso(createdMs),
    };
    if (rng.chance(0.88)) {
      review.comment = rng.pick(rating >= 4 ? POSITIVE_COMMENTS : rating === 3 ? NEUTRAL_COMMENTS : NEGATIVE_COMMENTS);
    }
    if (types.length > 0 && rng.chance(0.8)) review.connectorType = rng.pick(types);
    if (rng.chance(0.85)) review.chargedSuccessfully = rating >= 3 ? rng.chance(0.96) : rng.chance(0.3);
    if (rng.chance(rating <= 2 ? 0.6 : 0.18)) {
      const replyMs = Math.min(nowMs - MIN_MS, createdMs + rng.int(2, 72) * 60 * MIN_MS);
      review.vendorReply = {
        message: rng.pick(rating <= 2 ? VENDOR_REPLIES_NEGATIVE : VENDOR_REPLIES_POSITIVE),
        createdAt: iso(replyMs),
      };
    }
    return review;
  });
  return reviews.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Recomputes `rating` from a set of reviews (average rounded to 1 decimal). */
export function ratingFromReviews(reviews: Pick<Review, 'rating'>[]): { average: number; count: number } {
  if (reviews.length === 0) return { average: 0, count: 0 };
  const sum = reviews.reduce((s, r) => s + r.rating, 0);
  return { average: round1(sum / reviews.length), count: reviews.length };
}

// ---------------------------------------------------------------------------
// Curated dataset
// ---------------------------------------------------------------------------

function buildVendor(seed: number, vs: VendorSeed, nowMs: number): Vendor {
  const rng = new Rng(hashString(`${seed}:vendor:${vs.code}`));
  const createdMs = nowMs - vs.ageDays * DAY_MS - rng.int(0, 600) * MIN_MS;
  return {
    id: stableId(seed, 'vendor', vs.code),
    name: vs.name,
    legalName: vs.legalName,
    taxId: fakeGstin(vs.gstState, vs.name, () => rng.float()),
    website: `https://${vs.domain}.example`,
    supportEmail: `support@${vs.domain}.example`,
    supportPhone: `+91 80 0000 0${vs.phoneSuffix}`,
    brandColor: vs.brandColor,
    address: { ...vs.address },
    status: vs.status,
    ocpiPartyId: `IN*${vs.code}`,
    stationCount: 0,
    rating: { average: 0, count: 0 },
    ...chargingPartnerFields(vs.code, CHARGING_PLANS),
    createdAt: iso(createdMs),
    updatedAt: iso(Math.min(nowMs, createdMs + rng.int(1, Math.max(1, vs.ageDays)) * DAY_MS)),
  };
}

function buildPlaceStation(
  seed: number,
  place: PlaceSeed,
  vendor: Vendor,
  vs: VendorSeed,
  evseNumber: number,
  nowMs: number,
): { station: Station; quality: number } {
  const rng = new Rng(hashString(`${seed}:station:${place.key}`));
  const id = stableId(seed, 'station', place.key);
  const free = FREE_PLACE_KEYS.includes(place.key);
  const offline = OFFLINE_PLACE_KEYS.includes(place.key);
  const slots = [...slotsFor(place.venue, rng), ...(EXTRA_SLOTS[place.key] ?? [])];
  const pricing = pricingFor(rng, place.venue, vs.priceBias, free, 'INR', 1);
  const connectors = buildConnectors(rng, slots, id, `${vendor.ocpiPartyId}*E${evseNumber}`, seed, pricing, nowMs, offline);
  const createdMs = nowMs - rng.int(45, Math.max(60, vs.ageDays)) * DAY_MS - rng.int(0, 1439) * MIN_MS;
  const updatedMs = Math.max(createdMs, nowMs - rng.int(0, 40) * DAY_MS - rng.int(0, 1439) * MIN_MS);
  const parking = parkingFor(place.venue, rng);
  let description = rng.pick(DESCRIPTIONS[place.venue]);
  if (place.corridor) description += ` On the ${place.corridor}.`;
  if (free) description += ' Complimentary charging, sponsored by the venue.';
  if (place.unpublished) description = `Draft listing — commissioning in progress. ${description}`;

  const station: Station = {
    id,
    vendorId: vendor.id,
    vendorName: vendor.name,
    name: vs.pattern(place.label, place.venue),
    description,
    address: {
      line1: place.line1,
      ...(place.venue === 'MALL' ? { line2: rng.pick(['Basement level B1', 'Basement level B2', 'Parking level P3']) } : {}),
      city: place.city,
      state: place.state,
      postalCode: place.postalCode,
      country: 'IN',
    },
    location: { lat: place.lat, lng: place.lng },
    openingHours: openingHoursFor(place.venue, rng),
    amenities: amenitiesFor(place.venue, rng),
    accessType: accessFor(place.venue, rng),
    parkingFee: parking.parkingFee,
    ...(parking.parkingNotes ? { parkingNotes: parking.parkingNotes } : {}),
    phone: vendor.supportPhone,
    photos: photosFor(rng),
    connectors,
    rating: { average: 0, count: 0 },
    isPublished: !place.unpublished,
    isVerified: true,
    createdAt: iso(createdMs),
    updatedAt: iso(updatedMs),
  };
  const quality = offline ? 2.2 : 3.4 + rng.float() * 1.4;
  return { station, quality };
}

function buildUsers(seed: number, vendorsByCode: Map<string, Vendor>, nowMs: number): (User & { password: string })[] {
  const password = DEMO_PASSWORD;
  const at = (days: number) => iso(nowMs - days * DAY_MS);
  return [
    {
      id: stableId(seed, 'user', 'driver'),
      email: 'driver@echargex.demo',
      name: 'Aarav Sharma',
      phone: '+91 90000 00001',
      role: 'DRIVER',
      vehicles: [
        {
          id: stableId(seed, 'vehicle', 'driver:1'),
          make: 'Tata',
          model: 'Nexon EV',
          nickname: 'Daily driver',
          batteryKwh: 40.5,
          connectorTypes: ['CCS2', 'TYPE2'],
          isPrimary: true,
        },
      ],
      createdAt: at(120),
      password,
    },
    {
      id: stableId(seed, 'user', 'vendor'),
      email: 'vendor@echargex.demo',
      name: 'Priya Nair',
      phone: '+91 90000 00002',
      role: 'VENDOR_ADMIN',
      vendorId: vendorsByCode.get('VLT')?.id,
      vehicles: [],
      createdAt: at(900),
      password,
    },
    {
      id: stableId(seed, 'user', 'admin'),
      email: 'admin@echargex.demo',
      name: 'Kavya Menon',
      phone: '+91 90000 00003',
      role: 'PLATFORM_ADMIN',
      vehicles: [],
      createdAt: at(1100),
      password,
    },
    {
      id: stableId(seed, 'user', 'pending-vendor'),
      email: 'pending.vendor@echargex.demo',
      name: 'Rohan Kulkarni',
      phone: '+91 90000 00004',
      role: 'VENDOR_ADMIN',
      vendorId: vendorsByCode.get('OHM')?.id,
      vehicles: [],
      createdAt: at(2),
      password,
    },
  ];
}

export function createSeedDataset(opts: SeedOptions = {}): SeedDataset {
  const seed = opts.seed ?? 42;
  const nowMs = (opts.now ?? new Date()).getTime();

  const vendorsByCode = new Map<string, Vendor>();
  const seedsByCode = new Map<string, VendorSeed>();
  for (const vs of VENDOR_SEEDS) {
    vendorsByCode.set(vs.code, buildVendor(seed, vs, nowMs));
    seedsByCode.set(vs.code, vs);
  }

  const evseCounters = new Map<string, number>();
  const stations: Station[] = [];
  const reviews: Review[] = [];
  for (const place of PLACES) {
    const vendor = vendorsByCode.get(place.vendor);
    const vs = seedsByCode.get(place.vendor);
    if (!vendor || !vs) throw new Error(`Seed: unknown vendor ${place.vendor} for ${place.key}`);
    const evseNumber = (evseCounters.get(place.vendor) ?? 1000) + 1;
    evseCounters.set(place.vendor, evseNumber);
    const { station, quality } = buildPlaceStation(seed, place, vendor, vs, evseNumber, nowMs);
    if (station.isPublished) {
      const rng = new Rng(hashString(`${seed}:reviews:${place.key}`));
      const count = rng.chance(0.08) ? 0 : rng.int(2, 8);
      const stationReviews = buildReviews(rng, seed, station, quality, nowMs, count);
      station.rating = ratingFromReviews(stationReviews);
      reviews.push(...stationReviews);
    }
    stations.push(station);
  }

  const vendors = [...vendorsByCode.values()].map((v) => {
    const own = stations.filter((s) => s.vendorId === v.id && s.isPublished);
    const ownIds = new Set(own.map((s) => s.id));
    return { ...v, stationCount: own.length, rating: ratingFromReviews(reviews.filter((r) => ownIds.has(r.stationId))) };
  });

  const users = buildUsers(seed, vendorsByCode, nowMs);
  const commerce = buildCommerceSeed(seed, nowMs, vendors, stations, users.find((u) => u.role === 'DRIVER'));
  const allByCode = new Map<string, Vendor>();
  for (const v of vendors) {
    const code = VENDOR_SEEDS.find((vs) => stableId(seed, 'vendor', vs.code) === v.id)?.code;
    if (code) allByCode.set(code, v);
  }
  for (const ps of PARTNER_SEEDS) {
    const v = commerce.partnerVendors.find((x) => x.id === stableId(seed, 'vendor', ps.code));
    if (v) allByCode.set(ps.code, v);
  }
  return {
    vendors: [...vendors, ...commerce.partnerVendors],
    stations,
    reviews,
    users: [...users, commerce.partnerUser],
    customers: commerce.customers,
    services: commerce.services,
    wallets: commerce.wallets,
    walletTransactions: commerce.walletTransactions,
    sessions: commerce.sessions,
    bookings: commerce.bookings,
    ledger: commerce.ledger,
    payouts: commerce.payouts,
    serviceReviews: commerce.serviceReviews,
    payoutAccounts: buildPayoutAccounts(seed, allByCode, nowMs),
  };
}

// ---------------------------------------------------------------------------
// Synthetic stations around any point ("near me" anywhere in the world)
// ---------------------------------------------------------------------------

interface RegionInfo {
  country: string;
  currency: string;
  /** INR → local currency multiplier for prices. */
  factor: number;
}

/** Very rough region → currency mapping, good enough for synthetic demo data. */
export function regionForPoint(p: GeoPoint): RegionInfo {
  const inBox = (minLat: number, maxLat: number, minLng: number, maxLng: number) =>
    p.lat >= minLat && p.lat <= maxLat && p.lng >= minLng && p.lng <= maxLng;
  if (inBox(6, 37.5, 68, 97.5)) return { country: 'IN', currency: 'INR', factor: 1 };
  if (inBox(49.8, 59, -8.2, 1.8)) return { country: 'GB', currency: 'GBP', factor: 0.03 };
  if (inBox(35, 60, -10, 30)) return { country: 'ZZ', currency: 'EUR', factor: 0.026 };
  if (inBox(24, 50, -125, -66)) return { country: 'US', currency: 'USD', factor: 0.022 };
  if (inBox(50, 72, -141, -52)) return { country: 'CA', currency: 'CAD', factor: 0.03 };
  if (inBox(22, 26.5, 51, 56.5)) return { country: 'AE', currency: 'AED', factor: 0.07 };
  if (inBox(1.1, 1.5, 103.6, 104.1)) return { country: 'SG', currency: 'SGD', factor: 0.03 };
  if (inBox(-44, -10, 112, 154)) return { country: 'AU', currency: 'AUD', factor: 0.035 };
  return { country: 'ZZ', currency: 'USD', factor: 0.022 };
}

const BEARINGS = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'] as const;
const bearingName = (deg: number): string => BEARINGS[Math.round((((deg % 360) + 360) % 360) / 45) % 8] as string;

const NEARBY_VENUES: VenueType[] = ['HUB', 'HUB', 'FUEL', 'FUEL', 'MALL', 'RESTAURANT', 'OFFICE', 'TECH_PARK', 'HOTEL', 'RESIDENTIAL', 'METRO'];

export interface NearbyDataset {
  stations: Station[];
  reviews: Review[];
}

/**
 * Deterministic synthetic stations (with reviews) within ~1–15 km of `center`.
 * Only APPROVED charging-network vendors are used when any are supplied.
 */
export function generateNearbyDataset(
  center: GeoPoint,
  count: number,
  seed: number,
  vendors: Vendor[],
  now: Date = new Date(),
): NearbyDataset {
  // Only charging networks operate stations (super-app partners of other categories are skipped).
  const charging = vendors.filter((v) => !v.categories || v.categories.length === 0 || v.categories.includes('CHARGING_NETWORK'));
  const approved = charging.filter((v) => v.status === 'APPROVED');
  const pool = approved.length > 0 ? approved : charging;
  if (pool.length === 0 || count <= 0) return { stations: [], reviews: [] };
  const nowMs = now.getTime();
  const region = regionForPoint(center);
  const rng = new Rng(seed);
  const stations: Station[] = [];
  const reviews: Review[] = [];
  const seedTag = String(seed % 100_000).padStart(5, '0');

  for (let i = 0; i < count; i++) {
    const vendor = rng.pick(pool);
    const distanceKm = 1 + Math.pow(rng.float(), 0.8) * 14;
    const bearing = rng.float() * 360;
    const location = offsetPoint(center, distanceKm, bearing);
    const venue = rng.pick(NEARBY_VENUES);
    const id = stableId(seed, 'nearby-station', String(i));
    const slots = slotsFor(venue, rng);
    const pricing = pricingFor(rng, venue, 0, rng.chance(0.03), region.currency, region.factor);
    const partyId = vendor.ocpiPartyId ?? 'IN*ECX';
    const evsePrefix = `${partyId}*E9${seedTag}${String(i).padStart(2, '0')}`;
    const connectors = buildConnectors(rng, slots, id, evsePrefix, seed, pricing, nowMs, rng.chance(0.03));
    const hasDc = connectors.some((c) => c.powerType === 'DC');
    const parking = parkingFor(venue, rng);
    const createdMs = nowMs - rng.int(30, 700) * DAY_MS;
    const dir = bearingName(bearing);
    const station: Station = {
      id,
      vendorId: vendor.id,
      vendorName: vendor.name,
      name: `${vendor.name} ${hasDc ? 'Fast Charge' : 'Destination Charge'} – Point ${i + 1}`,
      description: rng.pick(DESCRIPTIONS[venue]),
      address: {
        line1: `Near ${dir} sector`,
        line2: `${distanceKm.toFixed(1)} km ${dir.toLowerCase()} of the area centre`,
        city: 'Nearby',
        state: 'Local area',
        postalCode: region.country === 'IN' ? String(rng.int(110001, 855117)) : String(rng.int(10000, 99999)),
        country: region.country,
      },
      location,
      openingHours: openingHoursFor(venue, rng),
      amenities: amenitiesFor(venue, rng),
      accessType: 'PUBLIC',
      parkingFee: parking.parkingFee,
      ...(parking.parkingNotes ? { parkingNotes: parking.parkingNotes } : {}),
      phone: vendor.supportPhone,
      photos: photosFor(rng),
      connectors,
      rating: { average: 0, count: 0 },
      isPublished: true,
      isVerified: true,
      createdAt: iso(createdMs),
      updatedAt: iso(Math.max(createdMs, nowMs - rng.int(0, 30) * DAY_MS)),
    };
    const quality = 3.4 + rng.float() * 1.4;
    const reviewCount = rng.chance(0.15) ? 0 : rng.int(1, 6);
    const stationReviews = buildReviews(rng, seed, station, quality, nowMs, reviewCount);
    station.rating = ratingFromReviews(stationReviews);
    stations.push(station);
    reviews.push(...stationReviews);
  }
  return { stations, reviews };
}

export function generateStationsAround(
  center: GeoPoint,
  count: number,
  seed: number,
  vendors: Vendor[],
  now: Date = new Date(),
): Station[] {
  return generateNearbyDataset(center, count, seed, vendors, now).stations;
}

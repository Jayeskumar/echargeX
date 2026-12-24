import {
  ACCESS_TYPES,
  AMENITIES,
  CONNECTOR_META,
  CONNECTOR_STATUSES,
  CONNECTOR_TYPES,
  DEFAULT_CURRENCY,
  POWER_TYPES,
  type AccessType,
  type Amenity,
  type ConnectorInput,
  type ConnectorStatus,
  type ConnectorType,
  type OpeningPeriod,
  type PowerType,
  type Station,
  type StationInput,
} from '@echargex/shared';
import { z } from 'zod';

import { MAX_STATION_PHOTOS } from '../constants';
import { isValidPhone, isValidPostalCode, parseDecimal, vmsg, vtext } from '../validation';

// ---------------------------------------------------------------------------
// Form value types — numeric inputs are kept as strings while editing and converted by
// `toStationInput`, so the form's input and output types are identical.
// ---------------------------------------------------------------------------
export type Weekday = OpeningPeriod['weekday'];

export interface HoursRow {
  weekday: Weekday;
  enabled: boolean;
  open: string;
  close: string;
}

export interface ConnectorFormValues {
  id?: string;
  evseId?: string;
  type: ConnectorType;
  powerType: PowerType;
  maxPowerKw: string;
  currency: string;
  pricePerKwh: string;
  pricePerMinute: string;
  sessionFee: string;
  idleFeePerMinute: string;
  status: ConnectorStatus;
}

export interface StationFormValues {
  name: string;
  description: string;
  address: { line1: string; line2: string; city: string; state: string; postalCode: string; country: string };
  lat: string;
  lng: string;
  twentyFourSeven: boolean;
  /** Always 7 rows, Monday first. */
  hours: HoursRow[];
  accessType: AccessType;
  parkingFee: boolean;
  parkingNotes: string;
  phone: string;
  amenities: Amenity[];
  photos: string[];
  connectors: ConnectorFormValues[];
  isPublished: boolean;
}

/** Display order (Monday first); values follow `OpeningPeriod.weekday` (0 = Sunday). */
export const WEEKDAY_ORDER: Weekday[] = [1, 2, 3, 4, 5, 6, 0];

export const MAX_CONNECTORS = 24;

/** Upper bound for a connector's rated power by power type (kW). */
export function maxPowerFor(powerType: PowerType): number {
  switch (powerType) {
    case 'DC':
      return 400;
    case 'AC_3_PHASE':
      return 43;
    default:
      return 22;
  }
}

/** Sensible default rating when a connector type / power type is picked. */
export function defaultPowerFor(type: ConnectorType, powerType: PowerType): number {
  if (type === 'BHARAT_AC001') return 3.3;
  if (type === 'BHARAT_DC001') return 15;
  if (powerType === 'DC') return type === 'CHADEMO' ? 50 : 60;
  if (powerType === 'AC_3_PHASE') return 22;
  return 7.4;
}

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLOSE_TIME_REGEX = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const CURRENCY_REGEX = /^[A-Z]{3}$/;

const isBlank = (v: string) => v.trim() === '';
const isNonNegative = (v: string) => {
  const n = parseDecimal(v);
  return Number.isFinite(n) && n >= 0;
};

/** Decimal text field: one issue at most (required → number → max), so messages never stack. */
const decimalField = ({ required, max }: { required: boolean; max?: number }) =>
  z.string().superRefine((raw, ctx) => {
    const v = raw.trim();
    if (isBlank(v)) {
      if (required) ctx.addIssue({ code: 'custom', message: vtext('required') });
      return;
    }
    if (!isNonNegative(v)) ctx.addIssue({ code: 'custom', message: vtext('number') });
    else if (max !== undefined && parseDecimal(v) > max) ctx.addIssue({ code: 'custom', message: vtext('maxValue', { max }) });
  });

export const connectorSchema = z
  .object({
    id: z.string().optional(),
    evseId: z.string().optional(),
    type: z.enum(CONNECTOR_TYPES),
    powerType: z.enum(POWER_TYPES),
    maxPowerKw: decimalField({ required: true }),
    currency: z.string().trim().toUpperCase().regex(CURRENCY_REGEX, vmsg('currency')),
    pricePerKwh: decimalField({ required: true, max: 1000 }),
    pricePerMinute: decimalField({ required: false, max: 100 }),
    sessionFee: decimalField({ required: false, max: 10000 }),
    idleFeePerMinute: decimalField({ required: false, max: 100 }),
    status: z.enum(CONNECTOR_STATUSES),
  })
  .superRefine((c, ctx) => {
    if (!CONNECTOR_META[c.type].powerTypes.includes(c.powerType)) {
      ctx.addIssue({ code: 'custom', path: ['powerType'], message: vtext('powerTypeMismatch', { type: CONNECTOR_META[c.type].short ?? c.type }) });
    }
    const kw = parseDecimal(c.maxPowerKw);
    if (Number.isFinite(kw)) {
      const max = maxPowerFor(c.powerType);
      if (kw <= 0) ctx.addIssue({ code: 'custom', path: ['maxPowerKw'], message: vtext('powerPositive') });
      else if (kw > max) ctx.addIssue({ code: 'custom', path: ['maxPowerKw'], message: vtext('powerMax', { max, powerType: c.powerType === 'DC' ? 'DC' : c.powerType === 'AC_3_PHASE' ? 'AC 3-phase' : 'AC' }) });
    }
  });

const hoursRowSchema = z.object({
  weekday: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]),
  enabled: z.boolean(),
  open: z.string(),
  close: z.string(),
});

const coordinate = (min: number, max: number, key: 'lat' | 'lng') =>
  z
    .string()
    .trim()
    .min(1, vmsg('required'))
    .refine((v) => {
      const n = parseDecimal(v);
      return Number.isFinite(n) && n >= min && n <= max;
    }, vmsg(key));

export const stationSchema = z
  .object({
    name: z.string().trim().min(3, vmsg('minChars', { min: 3 })).max(80, vmsg('tooLong', { max: 80 })),
    description: z.string().trim().max(500, vmsg('tooLong', { max: 500 })),
    address: z.object({
      line1: z.string().trim().min(3, vmsg('minChars', { min: 3 })).max(120, vmsg('tooLong', { max: 120 })),
      line2: z.string().trim().max(120, vmsg('tooLong', { max: 120 })),
      city: z.string().trim().min(2, vmsg('minChars', { min: 2 })).max(60, vmsg('tooLong', { max: 60 })),
      state: z.string().trim().min(2, vmsg('minChars', { min: 2 })).max(60, vmsg('tooLong', { max: 60 })),
      postalCode: z.string().trim().min(1, vmsg('required')),
      country: z.string().regex(/^[A-Z]{2}$/, vmsg('country')),
    }),
    lat: coordinate(-90, 90, 'lat'),
    lng: coordinate(-180, 180, 'lng'),
    twentyFourSeven: z.boolean(),
    hours: z.array(hoursRowSchema).length(7),
    accessType: z.enum(ACCESS_TYPES),
    parkingFee: z.boolean(),
    parkingNotes: z.string().trim().max(200, vmsg('tooLong', { max: 200 })),
    phone: z.string().trim().refine((v) => isBlank(v) || isValidPhone(v), vmsg('phone')),
    amenities: z.array(z.enum(AMENITIES)),
    photos: z.array(z.string().min(1)).max(MAX_STATION_PHOTOS, vmsg('maxPhotos', { max: MAX_STATION_PHOTOS })),
    connectors: z.array(connectorSchema).min(1, vmsg('connectorsMin')).max(MAX_CONNECTORS, vmsg('connectorsMax', { max: MAX_CONNECTORS })),
    isPublished: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.address.postalCode && !isValidPostalCode(v.address.postalCode, v.address.country)) {
      ctx.addIssue({ code: 'custom', path: ['address', 'postalCode'], message: vtext(v.address.country === 'IN' ? 'pin' : 'postalCode') });
    }
    if (v.twentyFourSeven) return;
    if (!v.hours.some((h) => h.enabled)) {
      ctx.addIssue({ code: 'custom', path: ['hours'], message: vtext('hoursRequired') });
      return;
    }
    v.hours.forEach((h, i) => {
      if (!h.enabled) return;
      if (!TIME_REGEX.test(h.open)) ctx.addIssue({ code: 'custom', path: ['hours', i, 'open'], message: vtext('time') });
      if (!CLOSE_TIME_REGEX.test(h.close)) ctx.addIssue({ code: 'custom', path: ['hours', i, 'close'], message: vtext('time') });
      else if (h.open === h.close) ctx.addIssue({ code: 'custom', path: ['hours', i, 'close'], message: vtext('timeSame') });
    });
  });

// ---------------------------------------------------------------------------
// Defaults & mapping
// ---------------------------------------------------------------------------
export function defaultHours(): HoursRow[] {
  return WEEKDAY_ORDER.map((weekday) => ({ weekday, enabled: true, open: '08:00', close: '22:00' }));
}

export function newConnector(type: ConnectorType = 'CCS2', currency: string = DEFAULT_CURRENCY): ConnectorFormValues {
  const powerType = CONNECTOR_META[type].powerTypes[0]!;
  return {
    type,
    powerType,
    maxPowerKw: String(defaultPowerFor(type, powerType)),
    currency,
    pricePerKwh: '',
    pricePerMinute: '',
    sessionFee: '',
    idleFeePerMinute: '',
    status: 'AVAILABLE',
  };
}

export function emptyStationForm(opts: { country?: string; phone?: string } = {}): StationFormValues {
  return {
    name: '',
    description: '',
    address: { line1: '', line2: '', city: '', state: '', postalCode: '', country: opts.country ?? 'IN' },
    lat: '',
    lng: '',
    twentyFourSeven: true,
    hours: defaultHours(),
    accessType: 'PUBLIC',
    parkingFee: false,
    parkingNotes: '',
    phone: opts.phone ?? '',
    amenities: [],
    photos: [],
    connectors: [newConnector()],
    isPublished: true,
  };
}

const str = (n: number | undefined): string => (n === undefined || n === null ? '' : String(n));

export function fromStation(station: Station): StationFormValues {
  const hours = defaultHours().map((row) => {
    const p = station.openingHours.periods?.find((x) => x.weekday === row.weekday);
    return p ? { weekday: row.weekday, enabled: true, open: p.open, close: p.close } : { ...row, enabled: station.openingHours.twentyFourSeven };
  });
  return {
    name: station.name,
    description: station.description ?? '',
    address: {
      line1: station.address.line1,
      line2: station.address.line2 ?? '',
      city: station.address.city,
      state: station.address.state,
      postalCode: station.address.postalCode,
      country: station.address.country,
    },
    lat: String(station.location.lat),
    lng: String(station.location.lng),
    twentyFourSeven: station.openingHours.twentyFourSeven,
    hours,
    accessType: station.accessType,
    parkingFee: station.parkingFee,
    parkingNotes: station.parkingNotes ?? '',
    phone: station.phone ?? '',
    amenities: [...station.amenities],
    photos: [...station.photos],
    connectors: station.connectors.map((c) => ({
      id: c.id,
      evseId: c.evseId,
      type: c.type,
      powerType: c.powerType,
      maxPowerKw: str(c.maxPowerKw),
      currency: c.tariff.currency,
      pricePerKwh: str(c.tariff.pricePerKwh),
      pricePerMinute: str(c.tariff.pricePerMinute),
      sessionFee: str(c.tariff.sessionFee),
      idleFeePerMinute: str(c.tariff.idleFeePerMinute),
      status: c.status,
    })),
    isPublished: station.isPublished,
  };
}

const optionalText = (v: string): string | undefined => (v.trim() ? v.trim() : undefined);
const optionalNumber = (v: string): number | undefined => (isBlank(v) ? undefined : parseDecimal(v));
const round = (n: number, digits: number) => Math.round(n * 10 ** digits) / 10 ** digits;

export function toConnectorInput(c: ConnectorFormValues): ConnectorInput {
  return {
    id: c.id,
    evseId: c.evseId,
    type: c.type,
    powerType: c.powerType,
    maxPowerKw: parseDecimal(c.maxPowerKw),
    tariff: {
      currency: c.currency.trim().toUpperCase(),
      pricePerKwh: parseDecimal(c.pricePerKwh),
      pricePerMinute: optionalNumber(c.pricePerMinute),
      sessionFee: optionalNumber(c.sessionFee),
      idleFeePerMinute: optionalNumber(c.idleFeePerMinute),
    },
    status: c.status,
  };
}

/** Maps (validated) form values to the API's StationInput. */
export function toStationInput(v: StationFormValues): StationInput {
  return {
    name: v.name.trim(),
    description: optionalText(v.description),
    address: {
      line1: v.address.line1.trim(),
      line2: optionalText(v.address.line2),
      city: v.address.city.trim(),
      state: v.address.state.trim(),
      postalCode: v.address.postalCode.trim().toUpperCase(),
      country: v.address.country,
    },
    location: { lat: round(parseDecimal(v.lat), 6), lng: round(parseDecimal(v.lng), 6) },
    openingHours: v.twentyFourSeven
      ? { twentyFourSeven: true }
      : {
          twentyFourSeven: false,
          periods: v.hours.filter((h) => h.enabled).map(({ weekday, open, close }) => ({ weekday, open, close })),
        },
    amenities: [...v.amenities],
    accessType: v.accessType,
    parkingFee: v.parkingFee,
    parkingNotes: optionalText(v.parkingNotes),
    phone: optionalText(v.phone),
    photos: [...v.photos],
    connectors: v.connectors.map(toConnectorInput),
    isPublished: v.isPublished,
  };
}

/** Rebuilds a StationInput from an existing station (used for quick publish/unpublish). */
export function stationToInput(station: Station, overrides: Partial<StationInput> = {}): StationInput {
  return {
    name: station.name,
    description: station.description,
    address: { ...station.address },
    location: { ...station.location },
    openingHours: station.openingHours.twentyFourSeven
      ? { twentyFourSeven: true }
      : { twentyFourSeven: false, periods: (station.openingHours.periods ?? []).map((p) => ({ ...p })) },
    amenities: [...station.amenities],
    accessType: station.accessType,
    parkingFee: station.parkingFee,
    parkingNotes: station.parkingNotes,
    phone: station.phone,
    photos: [...station.photos],
    connectors: station.connectors.map((c) => ({
      id: c.id,
      evseId: c.evseId,
      type: c.type,
      powerType: c.powerType,
      maxPowerKw: c.maxPowerKw,
      tariff: { ...c.tariff },
      status: c.status,
    })),
    isPublished: station.isPublished,
    ...overrides,
  };
}

/**
 * Maps API field paths (StationInput) to form field paths. Unknown paths are returned in `unmapped`
 * so the screen can show them in a banner.
 */
export function mapStationFieldErrors(errors: { field: string; message: string }[]): {
  mapped: { field: string; message: string }[];
  unmapped: string[];
} {
  const mapped: { field: string; message: string }[] = [];
  const unmapped: string[] = [];
  const direct = new Set(['name', 'description', 'phone', 'parkingNotes', 'photos', 'amenities', 'accessType', 'parkingFee', 'isPublished', 'connectors']);
  for (const { field, message } of errors) {
    const f = field.replace(/\[(\d+)\]/g, '.$1').replace(/^\./, '');
    if (f === 'location.lat' || f === 'location.lng') mapped.push({ field: f.slice('location.'.length), message });
    else if (f === 'location') mapped.push({ field: 'lat', message });
    else if (/^address\.(line1|line2|city|state|postalCode|country)$/.test(f)) mapped.push({ field: f, message });
    else if (/^connectors\.\d+\.tariff\.(currency|pricePerKwh|pricePerMinute|sessionFee|idleFeePerMinute)$/.test(f))
      mapped.push({ field: f.replace('.tariff.', '.'), message });
    else if (/^connectors\.\d+\.(type|powerType|maxPowerKw|status)$/.test(f)) mapped.push({ field: f, message });
    else if (direct.has(f)) mapped.push({ field: f, message });
    else unmapped.push(message);
  }
  return { mapped, unmapped };
}

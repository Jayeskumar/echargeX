/**
 * FICTIONAL charge-point operators used by the demo dataset. Names, tax ids, phone numbers and
 * addresses are invented; contact domains use the reserved ".example" TLD.
 */
import type { PostalAddress, VendorStatus } from '../domain';
import type { VendorCode, VenueType } from './places';

export interface VendorSeed {
  code: VendorCode;
  name: string;
  legalName: string;
  /** GST state code of the registered office. */
  gstState: string;
  /** Domain stem for website / support email (".example" is appended). */
  domain: string;
  phoneSuffix: string;
  brandColor: string;
  address: PostalAddress;
  status: VendorStatus;
  /** Station naming pattern; `{label}` is replaced with the venue label. */
  pattern: (label: string, venue: VenueType) => string;
  /** Price offset in INR/kWh applied to this network's tariffs. */
  priceBias: number;
  /** Age of the vendor account in days (relative to the dataset's `now`). */
  ageDays: number;
}

const addr = (line1: string, city: string, state: string, postalCode: string): PostalAddress => ({
  line1,
  city,
  state,
  postalCode,
  country: 'IN',
});

export const VENDOR_SEEDS: readonly VendorSeed[] = [
  {
    code: 'VLT',
    name: 'Voltaro Energy',
    legalName: 'Voltaro Energy Pvt Ltd',
    gstState: '29',
    domain: 'voltaro',
    phoneSuffix: '101',
    brandColor: '#047857',
    address: addr('4th Floor, Indigo Tech Square, Outer Ring Road, Bellandur', 'Bengaluru', 'Karnataka', '560103'),
    status: 'APPROVED',
    pattern: (l, v) => (v === 'HUB' || v === 'AIRPORT' ? `Voltaro Hub – ${l}` : `Voltaro – ${l}`),
    priceBias: 0.5,
    ageDays: 1040,
  },
  {
    code: 'CNS',
    name: 'ChargeNest',
    legalName: 'ChargeNest Networks Pvt Ltd',
    gstState: '27',
    domain: 'chargenest',
    phoneSuffix: '202',
    brandColor: '#6D28D9',
    address: addr('Unit 1203, Skyline Plaza, Andheri–Kurla Road', 'Mumbai', 'Maharashtra', '400059'),
    status: 'APPROVED',
    pattern: (l) => `ChargeNest @ ${l}`,
    priceBias: 0,
    ageDays: 880,
  },
  {
    code: 'AMW',
    name: 'AmpWay',
    legalName: 'AmpWay Mobility Solutions Pvt Ltd',
    gstState: '33',
    domain: 'ampway',
    phoneSuffix: '303',
    brandColor: '#C2410C',
    address: addr('No. 18, Cathedral Garden Road, Nungambakkam', 'Chennai', 'Tamil Nadu', '600034'),
    status: 'APPROVED',
    pattern: (l) => `AmpWay ${l}`,
    priceBias: -0.5,
    ageDays: 760,
  },
  {
    code: 'GLF',
    name: 'Gridleaf Power',
    legalName: 'Gridleaf Power Pvt Ltd',
    gstState: '27',
    domain: 'gridleaf',
    phoneSuffix: '404',
    brandColor: '#4D7C0F',
    address: addr('Office 7B, Riverbend Business Bay, Baner', 'Pune', 'Maharashtra', '411045'),
    status: 'APPROVED',
    pattern: (l) => `Gridleaf Power Point – ${l}`,
    priceBias: -1,
    ageDays: 690,
  },
  {
    code: 'ZAP',
    name: 'Zapster Charge',
    legalName: 'Zapster Charge Pvt Ltd',
    gstState: '36',
    domain: 'zapster',
    phoneSuffix: '505',
    brandColor: '#BE185D',
    address: addr('Plot 42, Kavuri Hills Phase 2, Madhapur', 'Hyderabad', 'Telangana', '500033'),
    status: 'APPROVED',
    pattern: (l, v) => (v === 'HUB' || v === 'FUEL' || v === 'HIGHWAY' ? `Zapster Rapid – ${l}` : `Zapster – ${l}`),
    priceBias: 1,
    ageDays: 610,
  },
  {
    code: 'MVT',
    name: 'MetroVolt',
    legalName: 'MetroVolt Urban Mobility Pvt Ltd',
    gstState: '07',
    domain: 'metrovolt',
    phoneSuffix: '606',
    brandColor: '#1D4ED8',
    address: addr('3rd Floor, Meridian Court, Barakhamba Road', 'New Delhi', 'Delhi', '110001'),
    status: 'APPROVED',
    pattern: (l) => `MetroVolt ${l}`,
    priceBias: 0.5,
    ageDays: 940,
  },
  {
    code: 'KNQ',
    name: 'Kinetiq Charge',
    legalName: 'Kinetiq Charge Infrastructure Pvt Ltd',
    gstState: '29',
    domain: 'kinetiq',
    phoneSuffix: '707',
    brandColor: '#A16207',
    address: addr('No. 9, Cunningham Crescent, Vasanth Nagar', 'Bengaluru', 'Karnataka', '560052'),
    status: 'APPROVED',
    pattern: (l) => `Kinetiq Charge – ${l}`,
    priceBias: 0,
    ageDays: 520,
  },
  {
    code: 'SPW',
    name: 'Sparkwell Mobility',
    legalName: 'Sparkwell Mobility Pvt Ltd',
    gstState: '32',
    domain: 'sparkwell',
    phoneSuffix: '808',
    brandColor: '#0E7490',
    address: addr('2nd Floor, Harbourview Towers, Marine Drive', 'Kochi', 'Kerala', '682031'),
    status: 'APPROVED',
    pattern: (l) => `Sparkwell ${l}`,
    priceBias: -0.5,
    ageDays: 450,
  },
  {
    code: 'TVH',
    name: 'TrailVolt Highways',
    legalName: 'TrailVolt Highway Charging Pvt Ltd',
    gstState: '24',
    domain: 'trailvolt',
    phoneSuffix: '909',
    brandColor: '#334155',
    address: addr('Block C, Sapphire Business Hub, SG Highway', 'Ahmedabad', 'Gujarat', '380054'),
    status: 'APPROVED',
    pattern: (l) => `TrailVolt Highway Plaza – ${l}`,
    priceBias: 1.5,
    ageDays: 400,
  },
  {
    code: 'OHM',
    name: 'Ohmlet EV',
    legalName: 'Ohmlet EV Charging Pvt Ltd',
    gstState: '08',
    domain: 'ohmlet',
    phoneSuffix: '010',
    brandColor: '#B91C1C',
    address: addr('S-14, Lal Kothi Scheme, Tonk Road', 'Jaipur', 'Rajasthan', '302015'),
    status: 'PENDING',
    pattern: (l) => `Ohmlet EV – ${l}`,
    priceBias: 0,
    ageDays: 2,
  },
];

const GSTIN_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** GSTIN check character (mod-36 algorithm used by the GST network). */
export function gstinCheckChar(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const value = GSTIN_CHARSET.indexOf(first14.charAt(i));
    const product = value * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return GSTIN_CHARSET.charAt((36 - (sum % 36)) % 36);
}

/**
 * Builds a well-formed (fictional) GSTIN: state code + PAN-shaped segment + entity number + "Z" + check char.
 * PAN shape: 3 letters, "C" (company), first letter of the name, 4 digits, 1 letter.
 */
export function fakeGstin(stateCode: string, name: string, rand: () => number): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const L = () => letters.charAt(Math.floor(rand() * letters.length));
  const digits = String(1000 + Math.floor(rand() * 9000));
  const first = (name.replace(/[^A-Za-z]/g, '').charAt(0) || 'X').toUpperCase();
  const pan = `AA${L()}C${first}${digits}${L()}`;
  const first14 = `${stateCode}${pan}1Z`;
  return first14 + gstinCheckChar(first14);
}

/** Format check for an Indian GSTIN (does not verify the check character). */
export const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

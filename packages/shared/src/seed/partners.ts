/**
 * FICTIONAL super-app partner brands (battery swap, servicing, installs, roadside help, rentals,
 * insurance, accessories). Names, tax ids, phones and addresses are invented; domains use ".example".
 */
import type { CommissionPlanId, PartnerCategory } from '../commerce';
import type { PostalAddress, VendorStatus } from '../domain';

export const SEED_CITIES = {
  Bengaluru: { lat: 12.9716, lng: 77.5946, state: 'Karnataka' },
  Chennai: { lat: 13.0827, lng: 80.2707, state: 'Tamil Nadu' },
  Mumbai: { lat: 19.076, lng: 72.8777, state: 'Maharashtra' },
  Pune: { lat: 18.5204, lng: 73.8567, state: 'Maharashtra' },
  Hyderabad: { lat: 17.385, lng: 78.4867, state: 'Telangana' },
  'New Delhi': { lat: 28.6139, lng: 77.209, state: 'Delhi' },
  Kochi: { lat: 9.9312, lng: 76.2673, state: 'Kerala' },
  Ahmedabad: { lat: 23.0225, lng: 72.5714, state: 'Gujarat' },
  Jaipur: { lat: 26.9124, lng: 75.7873, state: 'Rajasthan' },
} as const;
export type SeedCity = keyof typeof SEED_CITIES;

export interface ServiceSeed {
  category: PartnerCategory;
  title: string;
  description: string;
  /** GST-inclusive price in INR (major units). */
  priceInr: number;
  durationMinutes?: number;
  city: SeedCity;
}

export interface PartnerSeed {
  code: string;
  name: string;
  legalName: string;
  gstState: string;
  domain: string;
  phoneSuffix: string;
  brandColor: string;
  address: PostalAddress;
  status: VendorStatus;
  categories: PartnerCategory[];
  plan: CommissionPlanId;
  rateOverridePct?: number;
  ageDays: number;
  services: ServiceSeed[];
}

const addr = (line1: string, city: string, state: string, postalCode: string): PostalAddress => ({ line1, city, state, postalCode, country: 'IN' });

type Row = [title: string, priceInr: number, durationMinutes: number | undefined, city: SeedCity, description: string];
const services = (category: PartnerCategory, rows: Row[]): ServiceSeed[] =>
  rows.map(([title, priceInr, durationMinutes, city, description]) => ({
    category,
    title,
    priceInr,
    city,
    description,
    ...(durationMinutes ? { durationMinutes } : {}),
  }));

/** Commission plans of the 10 charging networks (by vendor code). */
export const CHARGING_PLANS: Record<string, { plan: CommissionPlanId; rateOverridePct?: number }> = {
  VLT: { plan: 'GROWTH' },
  CNS: { plan: 'ENTERPRISE', rateOverridePct: 4.5 },
  AMW: { plan: 'STARTER' },
  GLF: { plan: 'GROWTH' },
  ZAP: { plan: 'STARTER' },
  MVT: { plan: 'ENTERPRISE' },
  KNQ: { plan: 'STARTER' },
  SPW: { plan: 'GROWTH' },
  TVH: { plan: 'GROWTH' },
  OHM: { plan: 'STARTER' },
};

/** Code of the EV_SERVICE brand owned by the demo partner login (service.partner@echargex.demo). */
export const DEMO_SERVICE_PARTNER_CODE = 'MMD';

export const PARTNER_SEEDS: readonly PartnerSeed[] = [
  {
    code: 'SWS',
    name: 'SwapSure',
    legalName: 'SwapSure Energy Networks Pvt Ltd',
    gstState: '29',
    domain: 'swapsure',
    phoneSuffix: '411',
    brandColor: '#0E7490',
    address: addr('12, 80 Feet Road, Koramangala 4th Block', 'Bengaluru', 'Karnataka', '560034'),
    status: 'APPROVED',
    categories: ['BATTERY_SWAP'],
    plan: 'GROWTH',
    ageDays: 640,
    services: services('BATTERY_SWAP', [
      ['2-wheeler battery swap', 79, 5, 'Bengaluru', 'Swap a depleted scooter pack for a fully charged one in under 5 minutes.'],
      ['3-wheeler cargo pack swap', 149, 8, 'Bengaluru', 'Twin-pack swap for e-rickshaws and cargo 3-wheelers.'],
      ['Monthly swap pass (60 swaps)', 3499, undefined, 'Hyderabad', 'Unlimited-feel pass for delivery riders: 60 swaps valid 30 days.'],
      ['2-wheeler battery swap', 79, 5, 'Hyderabad', 'Swap a depleted scooter pack for a fully charged one in under 5 minutes.'],
      ['2-wheeler battery swap', 85, 5, 'New Delhi', 'Swap a depleted scooter pack for a fully charged one in under 5 minutes.'],
    ]),
  },
  {
    code: 'BTM',
    name: 'Battmo Swap',
    legalName: 'Battmo Mobility Pvt Ltd',
    gstState: '27',
    domain: 'battmo',
    phoneSuffix: '412',
    brandColor: '#4D7C0F',
    address: addr('Office 7, Baner Road, Baner', 'Pune', 'Maharashtra', '411045'),
    status: 'APPROVED',
    categories: ['BATTERY_SWAP'],
    plan: 'STARTER',
    ageDays: 410,
    services: services('BATTERY_SWAP', [
      ['Scooter battery swap', 75, 5, 'Pune', 'Kiosk swap for Battmo-compatible scooter packs.'],
      ['Scooter battery swap', 75, 5, 'Mumbai', 'Kiosk swap for Battmo-compatible scooter packs.'],
      ['Fleet swap subscription (weekly)', 899, undefined, 'Mumbai', 'Weekly swap plan for fleet riders, 15 swaps included.'],
    ]),
  },
  {
    code: 'MMD',
    name: 'MotoMend EV Care',
    legalName: 'MotoMend Automotive Services Pvt Ltd',
    gstState: '29',
    domain: 'motomend',
    phoneSuffix: '413',
    brandColor: '#1D4ED8',
    address: addr('No. 44, 100 Feet Road, Indiranagar', 'Bengaluru', 'Karnataka', '560038'),
    status: 'APPROVED',
    categories: ['EV_SERVICE'],
    plan: 'GROWTH',
    ageDays: 720,
    services: services('EV_SERVICE', [
      ['Periodic EV service', 2499, 120, 'Bengaluru', 'Manufacturer-schedule service: brakes, coolant, cabin filter, software check and wash.'],
      ['Battery health diagnostics', 999, 45, 'Bengaluru', 'State-of-health report for the HV battery with cell-balance check.'],
      ['Doorstep tyre rotation & alignment', 1299, 60, 'Bengaluru', 'Technician visits your home or office; EV-rated torque specs.'],
      ['Periodic EV service', 2599, 120, 'Mumbai', 'Manufacturer-schedule service: brakes, coolant, cabin filter, software check and wash.'],
      ['Brake & suspension check', 1499, 90, 'New Delhi', 'Regen-aware brake inspection, pad wear and suspension bushes.'],
      ['AC & cabin air service', 1799, 75, 'Chennai', 'Heat-pump / AC performance check, refrigerant top-up and filter.'],
    ]),
  },
  {
    code: 'TQL',
    name: 'Torqline Garage',
    legalName: 'Torqline Garage Solutions LLP',
    gstState: '36',
    domain: 'torqline',
    phoneSuffix: '414',
    brandColor: '#9333EA',
    address: addr('Plot 9, Road No. 36, Jubilee Hills', 'Hyderabad', 'Telangana', '500033'),
    status: 'APPROVED',
    categories: ['EV_SERVICE'],
    plan: 'STARTER',
    ageDays: 300,
    services: services('EV_SERVICE', [
      ['EV general service', 1999, 120, 'Hyderabad', 'Multi-brand EV service with 25-point inspection.'],
      ['Motor & inverter diagnostics', 1499, 60, 'Hyderabad', 'Fault-code scan and drive-unit noise diagnosis.'],
      ['Underbody battery-guard inspection', 799, 40, 'Pune', 'Checks the battery tray for impact damage and corrosion.'],
    ]),
  },
  {
    code: 'WWT',
    name: 'WallWatt Installs',
    legalName: 'WallWatt Electricals Pvt Ltd',
    gstState: '27',
    domain: 'wallwatt',
    phoneSuffix: '415',
    brandColor: '#B45309',
    address: addr('3rd Floor, Lodha Supremus, Lower Parel', 'Mumbai', 'Maharashtra', '400013'),
    status: 'APPROVED',
    categories: ['HOME_CHARGER_INSTALL'],
    plan: 'STARTER',
    ageDays: 520,
    services: services('HOME_CHARGER_INSTALL', [
      ['Home site survey', 499, 60, 'Mumbai', 'Electrician checks load, earthing and cable route for a home charger.'],
      ['7.4 kW wallbox + standard install', 42999, 240, 'Mumbai', 'Smart 7.4 kW Type 2 wallbox with up to 15 m wiring and MCB/RCD.'],
      ['3.3 kW socket install', 6999, 120, 'Pune', 'Dedicated 16 A industrial socket with RCBO for portable chargers.'],
      ['7.4 kW wallbox + standard install', 41999, 240, 'Ahmedabad', 'Smart 7.4 kW Type 2 wallbox with up to 15 m wiring and MCB/RCD.'],
    ]),
  },
  {
    code: 'HVT',
    name: 'Hearthvolt',
    legalName: 'Hearthvolt Technologies Pvt Ltd',
    gstState: '07',
    domain: 'hearthvolt',
    phoneSuffix: '416',
    brandColor: '#BE185D',
    address: addr('B-21, Okhla Industrial Area Phase 2', 'New Delhi', 'Delhi', '110020'),
    status: 'APPROVED',
    categories: ['HOME_CHARGER_INSTALL', 'ACCESSORIES'],
    plan: 'GROWTH',
    ageDays: 470,
    services: [
      ...services('HOME_CHARGER_INSTALL', [
        ['11 kW 3-phase wallbox install', 54999, 300, 'New Delhi', '3-phase smart wallbox with load balancing and app control.'],
        ['Society parking charger install', 47999, 360, 'Bengaluru', 'Install in apartment basement with metered sub-panel and RWA paperwork.'],
        ['Home site survey', 399, 45, 'Jaipur', 'Load and earthing check before installation.'],
      ]),
      ...services('ACCESSORIES', [['Wallbox weather cover', 1899, undefined, 'New Delhi', 'UV-stable polycarbonate cover for outdoor wallboxes.']]),
    ],
  },
  {
    code: 'RSA',
    name: 'RescueAmp',
    legalName: 'RescueAmp Roadside Services Pvt Ltd',
    gstState: '33',
    domain: 'rescueamp',
    phoneSuffix: '417',
    brandColor: '#DC2626',
    address: addr('No. 5, GST Road, Guindy', 'Chennai', 'Tamil Nadu', '600032'),
    status: 'APPROVED',
    categories: ['ROADSIDE_ASSISTANCE'],
    plan: 'ENTERPRISE',
    rateOverridePct: 4,
    ageDays: 830,
    services: services('ROADSIDE_ASSISTANCE', [
      ['Mobile charging (up to 10 kWh)', 1499, 60, 'Chennai', 'Van-mounted DC charger reaches you with enough range to get to a station.'],
      ['Flatbed tow (up to 25 km)', 2999, 90, 'Chennai', 'EV-safe flatbed towing to the nearest service centre or home.'],
      ['Mobile charging (up to 10 kWh)', 1599, 60, 'Bengaluru', 'Van-mounted DC charger reaches you with enough range to get to a station.'],
      ['Flatbed tow (up to 25 km)', 3199, 90, 'Mumbai', 'EV-safe flatbed towing to the nearest service centre or home.'],
      ['Mobile charging (up to 10 kWh)', 1499, 60, 'Kochi', 'Van-mounted DC charger reaches you with enough range to get to a station.'],
      ['Annual roadside plan', 1999, undefined, 'Hyderabad', '12 months of 24×7 roadside help: 4 call-outs, 2 tows, 2 mobile charges.'],
    ]),
  },
  {
    code: 'RVR',
    name: 'Rovanta Rentals',
    legalName: 'Rovanta Mobility Rentals Pvt Ltd',
    gstState: '29',
    domain: 'rovanta',
    phoneSuffix: '418',
    brandColor: '#0F766E',
    address: addr('Ground Floor, Embassy Golf Links, Domlur', 'Bengaluru', 'Karnataka', '560071'),
    status: 'APPROVED',
    categories: ['EV_RENTAL'],
    plan: 'GROWTH',
    ageDays: 560,
    services: services('EV_RENTAL', [
      ['Electric hatchback – 4 hours', 1199, 240, 'Bengaluru', 'Self-drive compact EV, 120 km included, charged to 90%.'],
      ['Electric SUV – 1 day', 3999, 1440, 'Bengaluru', 'Self-drive electric SUV for 24 hours, 250 km included.'],
      ['Electric scooter – 1 day', 449, 1440, 'Pune', 'Scooter rental with helmet and swap credits.'],
      ['Weekend EV getaway (48 h)', 7499, 2880, 'Mumbai', 'Friday-to-Sunday SUV rental with highway charging credits.'],
    ]),
  },
  {
    code: 'ZPK',
    name: 'ZipKey EV Rentals',
    legalName: 'ZipKey Rentals Pvt Ltd',
    gstState: '24',
    domain: 'zipkey',
    phoneSuffix: '419',
    brandColor: '#7C3AED',
    address: addr('Office 302, Sindhu Bhavan Road, Bodakdev', 'Ahmedabad', 'Gujarat', '380054'),
    status: 'PENDING',
    categories: ['EV_RENTAL'],
    plan: 'STARTER',
    ageDays: 3,
    services: services('EV_RENTAL', [
      ['Electric sedan – 1 day', 3499, 1440, 'Ahmedabad', 'Self-drive electric sedan, 200 km included.'],
      ['Airport drop (EV)', 899, 60, 'Ahmedabad', 'Chauffeured EV transfer to the airport.'],
    ]),
  },
  {
    code: 'ASI',
    name: 'AmpShield EV Insure',
    legalName: 'AmpShield Insurance Brokers Pvt Ltd',
    gstState: '27',
    domain: 'ampshield',
    phoneSuffix: '420',
    brandColor: '#1E3A8A',
    address: addr('Level 9, One BKC, Bandra Kurla Complex', 'Mumbai', 'Maharashtra', '400051'),
    status: 'APPROVED',
    categories: ['INSURANCE'],
    plan: 'ENTERPRISE',
    ageDays: 950,
    services: services('INSURANCE', [
      ['Battery protection plan (1 year)', 4999, 30, 'Mumbai', 'Covers HV battery failure beyond warranty, water ingress and BMS faults.'],
      ['Zero-depreciation EV add-on', 2499, 20, 'Bengaluru', 'Full claim value on body and battery parts for one year.'],
      ['Charger & cable cover', 799, 15, 'New Delhi', 'Theft and damage cover for portable chargers and wallboxes.'],
    ]),
  },
  {
    code: 'SKT',
    name: 'Socketly',
    legalName: 'Socketly Retail Pvt Ltd',
    gstState: '32',
    domain: 'socketly',
    phoneSuffix: '421',
    brandColor: '#EA580C',
    address: addr('Door 21/4, MG Road, Ravipuram', 'Kochi', 'Kerala', '682016'),
    status: 'APPROVED',
    categories: ['ACCESSORIES'],
    plan: 'STARTER',
    ageDays: 380,
    services: services('ACCESSORIES', [
      ['Type 2 portable charging cable (5 m)', 14999, undefined, 'Kochi', 'Mode 3 Type 2 to Type 2, 32 A, IP55, with carry bag. Delivered in 2 days.'],
      ['15 A to Type 2 portable charger', 12499, undefined, 'Bengaluru', 'Plug-and-charge from a 15 A socket, adjustable current.'],
      ['Bharat AC001 charging cable', 6999, undefined, 'Jaipur', 'Cable for Bharat AC001 points, 3 m.'],
    ]),
  },
  {
    code: 'CWK',
    name: 'Coilworks EV',
    legalName: 'Coilworks Components LLP',
    gstState: '08',
    domain: 'coilworks',
    phoneSuffix: '422',
    brandColor: '#475569',
    address: addr('E-31, Malviya Industrial Area', 'Jaipur', 'Rajasthan', '302017'),
    status: 'APPROVED',
    categories: ['ACCESSORIES'],
    plan: 'STARTER',
    ageDays: 260,
    services: services('ACCESSORIES', [
      ['CCS2 connector cleaning kit', 699, undefined, 'Jaipur', 'Contact cleaner, brushes and dust caps for CCS2 inlets.'],
      ['Cable organiser wall mount', 1199, undefined, 'Ahmedabad', 'Powder-coated holster and hook for home charging cables.'],
    ]),
  },
];

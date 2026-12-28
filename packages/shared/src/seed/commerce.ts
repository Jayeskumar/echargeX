/**
 * Super-app seed: partner brands & services, wallets, ~60 days of paid charging sessions and
 * service bookings, the matching wallet transactions, ledger rows and weekly payouts.
 * Deterministic for (seed, now). Money is integer minor units (paise).
 */
import {
  computeCommission,
  computeSessionCost,
  fromMinor,
  MAX_TOP_UP_MINOR,
  REWARD_POINTS_PER_100,
  simulateEnergyKwh,
  toMinor,
  type ChargingSession,
  type LedgerEntry,
  type LedgerKind,
  type PartnerService,
  type Payout,
  type PaymentMethod,
  type ServiceBooking,
  type ServiceReview,
  type Wallet,
  type WalletTransaction,
  type WalletTxnType,
} from '../commerce';
import type { GeoPoint, RatingSummary, Station, User, Vendor } from '../domain';
import { offsetPoint } from '../geo';
import { hashString, mulberry32, uuidV4 } from '../ids';
import { buildPayouts, DAY_MS, planOf } from './ledger';
import { DEMO_PASSWORD } from './password';
import { DEMO_SERVICE_PARTNER_CODE, PARTNER_SEEDS, SEED_CITIES, type PartnerSeed, type SeedCity } from './partners';
import { attachServiceReviews, ratingFromServices } from './service-reviews';
import { REVIEWER_NAMES } from './text';
import { fakeGstin } from './vendors';

const MIN_MS = 60_000;
const HOUR_MS = 3_600_000;
export const HISTORY_DAYS = 60;
export const DEMO_DRIVER_BALANCE_MINOR = 1_500_00;

/** A wallet transaction with its owner (the API stores this column; the client contract omits it). */
export type SeedWalletTransaction = WalletTransaction & { userId: string };

export interface CommerceSeed {
  partnerVendors: Vendor[];
  partnerUser: User & { password: string };
  customers: (User & { password: string })[];
  services: PartnerService[];
  wallets: Wallet[];
  walletTransactions: SeedWalletTransaction[];
  sessions: ChargingSession[];
  bookings: ServiceBooking[];
  /** Reviews of COMPLETED bookings (newest first); each is also embedded as `booking.review`. */
  serviceReviews: ServiceReview[];
  ledger: LedgerEntry[];
  payouts: Payout[];
}

class Rng {
  private readonly next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  float(): number {
    return this.next();
  }
  int(min: number, max: number): number {
    return min + Math.floor(this.next() * (max - min + 1));
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)] as T;
  }
  /** Weighted pick (`weights[i]` > 0). */
  weighted<T>(items: readonly T[], weights: readonly number[]): T {
    const total = weights.reduce((n, w) => n + w, 0);
    let r = this.next() * total;
    for (let i = 0; i < items.length; i++) {
      r -= weights[i] ?? 0;
      if (r <= 0) return items[i] as T;
    }
    return items[items.length - 1] as T;
  }
}

const sid = (seed: number, ns: string, key: string): string => uuidV4(mulberry32(hashString(`${seed}:${ns}:${key}`)));
const iso = (ms: number): string => new Date(ms).toISOString();
const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;

// ---------------------------------------------------------------------------
// Partners & services
// ---------------------------------------------------------------------------

function buildPartnerVendor(seed: number, ps: PartnerSeed, nowMs: number): Vendor {
  const rng = new Rng(hashString(`${seed}:vendor:${ps.code}`));
  const createdMs = nowMs - ps.ageDays * DAY_MS - rng.int(0, 600) * MIN_MS;
  return {
    id: sid(seed, 'vendor', ps.code),
    name: ps.name,
    legalName: ps.legalName,
    taxId: fakeGstin(ps.gstState, ps.name, () => rng.float()),
    website: `https://${ps.domain}.example`,
    supportEmail: `support@${ps.domain}.example`,
    supportPhone: `+91 80 0000 0${ps.phoneSuffix}`,
    brandColor: ps.brandColor,
    address: { ...ps.address },
    status: ps.status,
    stationCount: 0,
    rating: { average: 0, count: 0 },
    categories: ps.categories.slice(),
    commissionPlan: ps.plan,
    commissionRateOverridePct: ps.rateOverridePct ?? null,
    serviceCount: 0,
    createdAt: iso(createdMs),
    updatedAt: iso(Math.min(nowMs, createdMs + rng.int(1, Math.max(1, ps.ageDays)) * DAY_MS)),
  };
}

function buildServices(seed: number, ps: PartnerSeed, vendor: Vendor, nowMs: number): PartnerService[] {
  return ps.services.map((s, i) => {
    const rng = new Rng(hashString(`${seed}:service:${ps.code}:${i}`));
    const centre = SEED_CITIES[s.city];
    const location: GeoPoint = offsetPoint({ lat: centre.lat, lng: centre.lng }, 0.8 + rng.float() * 7, rng.float() * 360);
    const createdMs = Math.max(Date.parse(vendor.createdAt), nowMs - rng.int(20, Math.max(21, ps.ageDays)) * DAY_MS);
    const rating: RatingSummary = vendor.status === 'APPROVED' ? { average: round1(3.9 + rng.float() * 1.0), count: rng.int(6, 240) } : { average: 0, count: 0 };
    const service: PartnerService = {
      id: sid(seed, 'service', `${ps.code}:${i}`),
      vendorId: vendor.id,
      vendorName: vendor.name,
      vendorBrandColor: vendor.brandColor,
      category: s.category,
      title: s.title,
      description: s.description,
      priceMinor: toMinor(s.priceInr),
      currency: 'INR',
      serviceArea: s.city,
      location: { lat: round2(location.lat * 100) / 100, lng: round2(location.lng * 100) / 100 },
      rating,
      isPublished: vendor.status === 'APPROVED',
      createdAt: iso(createdMs),
      updatedAt: iso(Math.min(nowMs, createdMs + rng.int(0, 15) * DAY_MS)),
    };
    if (s.durationMinutes) service.durationMinutes = s.durationMinutes;
    return service;
  });
}

function buildCustomers(seed: number, nowMs: number): (User & { password: string })[] {
  return REVIEWER_NAMES.slice(0, 36).map((name, i) => {
    const rng = new Rng(hashString(`${seed}:customer:${i}`));
    const n = String(i + 1).padStart(2, '0');
    return {
      id: sid(seed, 'customer', String(i)),
      email: `customer${n}@customers.echargex.demo`,
      name,
      phone: `+91 90001 000${n}`,
      role: 'DRIVER' as const,
      vehicles: [],
      createdAt: iso(nowMs - rng.int(70, 700) * DAY_MS),
      password: DEMO_PASSWORD,
    };
  });
}

// ---------------------------------------------------------------------------
// Money events → wallet transactions + ledger
// ---------------------------------------------------------------------------

interface MoneyEvent {
  at: number;
  seq: number;
  userId: string;
  /** Positive amount; direction from `type`. */
  amountMinor: number;
  type: Exclude<WalletTxnType, 'TOP_UP' | 'REWARD'>;
  description: string;
  reference: { kind: 'SESSION' | 'BOOKING'; id: string };
  ledger?: { vendorId: string; kind: LedgerKind; description: string };
  /** Reward points earned with this payment. */
  points: number;
}

const pointsFor = (minor: number): number => Math.floor(fromMinor(minor) / 100) * REWARD_POINTS_PER_100;
const TOP_UP_STEPS_INR = [500, 1000, 2000, 5000, 10000, 20000] as const;
const DEMO_TOP_UP_STEPS_INR = [500, 1000] as const;
const METHODS: readonly PaymentMethod[] = ['UPI', 'UPI', 'UPI', 'CARD', 'NETBANKING'];

/** Commission breakdown for a vendor's plan (+ override). */
function breakdownFor(vendor: Vendor, grossMinor: number) {
  return computeCommission(grossMinor, planOf(vendor), vendor.commissionRateOverridePct);
}

// ---------------------------------------------------------------------------
// Main builder
// ---------------------------------------------------------------------------

export function buildCommerceSeed(
  seed: number,
  nowMs: number,
  chargingVendors: Vendor[],
  stations: Station[],
  demoDriver: User | undefined,
): CommerceSeed {
  const partnerVendors: Vendor[] = [];
  const services: PartnerService[] = [];
  for (const ps of PARTNER_SEEDS) {
    const vendor = buildPartnerVendor(seed, ps, nowMs);
    const own = buildServices(seed, ps, vendor, nowMs);
    vendor.serviceCount = own.filter((s) => s.isPublished).length;
    vendor.rating = ratingFromServices(own);
    partnerVendors.push(vendor);
    services.push(...own);
  }
  const demoPartnerVendor = partnerVendors.find((v) => v.id === sid(seed, 'vendor', DEMO_SERVICE_PARTNER_CODE));
  const partnerUser: User & { password: string } = {
    id: sid(seed, 'user', 'service-partner'),
    email: 'service.partner@echargex.demo',
    name: 'Imran Shaikh',
    phone: '+91 90000 00005',
    role: 'VENDOR_ADMIN',
    vendorId: demoPartnerVendor?.id,
    vehicles: [],
    createdAt: iso(nowMs - 700 * DAY_MS),
    password: DEMO_PASSWORD,
  };

  const customers = buildCustomers(seed, nowMs);
  const allVendors = new Map<string, Vendor>([...chargingVendors, ...partnerVendors].map((v) => [v.id, v]));
  const userNames = new Map<string, string>(customers.map((c) => [c.id, c.name]));
  if (demoDriver) userNames.set(demoDriver.id, demoDriver.name);

  const events: MoneyEvent[] = [];
  let seq = 0;
  const rng = new Rng(hashString(`${seed}:commerce-history`));
  const todayStart = Date.parse(`${iso(nowMs).slice(0, 10)}T00:00:00.000Z`);
  const pickCustomer = () => rng.pick(customers).id;

  // --- charging sessions ---------------------------------------------------
  const approvedCharging = new Set(chargingVendors.filter((v) => v.status === 'APPROVED').map((v) => v.id));
  const chargeable = stations.filter(
    (s) => s.isPublished && approvedCharging.has(s.vendorId) && s.connectors.some((c) => c.tariff.currency === 'INR' && c.tariff.pricePerKwh > 0),
  );
  const sessions: ChargingSession[] = [];
  const demoBattery = demoDriver?.vehicles.find((v) => v.isPrimary)?.batteryKwh;
  for (let d = HISTORY_DAYS; d >= 0; d--) {
    const dayStart = todayStart - d * DAY_MS;
    const weekday = new Date(dayStart).getUTCDay();
    const growth = 0.7 + 0.6 * (1 - d / HISTORY_DAYS);
    const weekend = weekday === 0 || weekday === 6 ? 1.3 : 1;
    const count = Math.round((16 + rng.int(0, 6)) * growth * weekend);
    for (let k = 0; k < count && chargeable.length > 0; k++) {
      const station = rng.pick(chargeable);
      const vendor = allVendors.get(station.vendorId);
      const connectors = station.connectors.filter((c) => c.tariff.currency === 'INR' && c.tariff.pricePerKwh > 0);
      const connector = rng.pick(connectors);
      const isDemo = !!demoDriver && d >= 2 && rng.chance(0.045);
      const userId = isDemo && demoDriver ? demoDriver.id : pickCustomer();
      const isDc = connector.powerType === 'DC';
      const duration = isDc ? rng.int(18, 55) : rng.int(45, 210);
      const startMs = dayStart + rng.int(6 * 60, 22 * 60) * MIN_MS;
      const endMs = startMs + duration * MIN_MS;
      if (!vendor || endMs > nowMs - 30 * MIN_MS) continue;
      const batteryKwh = isDemo && demoBattery ? demoBattery : rng.int(30, 72);
      const energyKwh = round2(Math.min(simulateEnergyKwh(connector.maxPowerKw, duration), batteryKwh * (0.35 + rng.float() * 0.5)));
      const reservedMinutes = rng.chance(0.12) ? rng.pick([5, 10, 15]) : 0;
      const createdMs = reservedMinutes > 0 ? startMs - rng.int(2, reservedMinutes) * MIN_MS : startMs;
      const cost = computeSessionCost(connector.tariff, energyKwh, duration, { reservedMinutes });
      const id = sid(seed, 'session', `${d}:${k}`);
      const session: ChargingSession = {
        id,
        userId,
        stationId: station.id,
        stationName: station.name,
        vendorId: vendor.id,
        vendorName: vendor.name,
        connectorId: connector.id,
        connectorType: connector.type,
        evseId: connector.evseId,
        maxPowerKw: connector.maxPowerKw,
        status: 'COMPLETED',
        reservedMinutes,
        startedAt: iso(startMs),
        endedAt: iso(endMs),
        energyKwh,
        durationMinutes: duration,
        socGainedPct: Math.min(100, Math.round((energyKwh / batteryKwh) * 100)),
        tariff: { ...connector.tariff },
        cost,
        currency: 'INR',
        paymentStatus: 'PAID',
        createdAt: iso(createdMs),
        updatedAt: iso(endMs),
      };
      if (reservedMinutes > 0) session.reservedUntil = iso(createdMs + reservedMinutes * MIN_MS);
      sessions.push(session);
      if (cost.reservationFeeMinor > 0) {
        events.push({
          at: createdMs,
          seq: seq++,
          userId,
          amountMinor: cost.reservationFeeMinor,
          type: 'RESERVATION_FEE',
          description: `Reservation · ${station.name}`,
          reference: { kind: 'SESSION', id },
          ledger: { vendorId: vendor.id, kind: 'RESERVATION', description: `Reservation fee · ${station.name}` },
          points: 0,
        });
      }
      const payable = cost.totalMinor - cost.reservationFeeMinor;
      if (payable > 0) {
        events.push({
          at: endMs,
          seq: seq++,
          userId,
          amountMinor: payable,
          type: 'CHARGING_PAYMENT',
          description: `Charging · ${station.name}`,
          reference: { kind: 'SESSION', id },
          ledger: { vendorId: vendor.id, kind: 'CHARGING', description: `Charging ${energyKwh.toFixed(2)} kWh · ${station.name}` },
          points: pointsFor(cost.totalMinor),
        });
      }
    }
  }

  // --- service bookings ----------------------------------------------------
  const bookable = services.filter((s) => s.isPublished);
  // Cheap, frequent services (swaps, diagnostics) are booked far more often than wallbox installs.
  const bookWeights = bookable.map((s) => 1 / Math.sqrt(Math.max(1, fromMinor(s.priceMinor))));
  const bookings: ServiceBooking[] = [];
  const ADDRESSES = ['Flat 402, Palm Meadows', 'B-17, Green Park Extension', 'Tower C, Prestige Shantiniketan', 'House 9, 3rd Cross, HSR Layout', 'Office parking P2, Tech Park'];
  const pushBooking = (key: string, service: PartnerService, userId: string, scheduledMs: number, createdMs: number, status: ServiceBooking['status']) => {
    const vendor = allVendors.get(service.vendorId);
    if (!vendor) return;
    const id = sid(seed, 'booking', key);
    const booking: ServiceBooking = {
      id,
      serviceId: service.id,
      serviceTitle: service.title,
      category: service.category,
      vendorId: vendor.id,
      vendorName: vendor.name,
      userId,
      userName: userNames.get(userId) ?? 'eChargeX driver',
      scheduledAt: iso(scheduledMs),
      status,
      amountMinor: service.priceMinor,
      currency: service.currency,
      paymentStatus: 'PAID',
      createdAt: iso(createdMs),
      updatedAt: iso(createdMs),
    };
    // Timeline (own PRNG stream so the rest of the history stays put).
    const tl = new Rng(hashString(`${seed}:booking-timeline:${key}`));
    if (status === 'COMPLETED') {
      const startedMs = scheduledMs + tl.int(0, 15) * MIN_MS;
      const plannedMs = Math.round((service.durationMinutes ?? 30) * (0.9 + tl.float() * 0.35)) * MIN_MS;
      // Long rentals that would end in the future were returned early.
      const completedMs = Math.min(startedMs + plannedMs, nowMs - tl.int(20, 90) * MIN_MS);
      booking.startedAt = iso(startedMs);
      booking.completedAt = iso(Math.max(startedMs + MIN_MS, completedMs));
      booking.updatedAt = booking.completedAt;
    }
    if (['EV_SERVICE', 'HOME_CHARGER_INSTALL', 'ROADSIDE_ASSISTANCE'].includes(service.category)) {
      booking.address = `${rng.pick(ADDRESSES)}, ${service.serviceArea}`;
    }
    if (rng.chance(0.25)) booking.notes = rng.pick(['Please call on arrival.', 'Car is in basement B2.', 'Prefer morning slot.', 'Gate code at security.']);
    events.push({
      at: createdMs,
      seq: seq++,
      userId,
      amountMinor: service.priceMinor,
      type: 'SERVICE_PAYMENT',
      description: `${service.title} · ${vendor.name}`,
      reference: { kind: 'BOOKING', id },
      ledger: { vendorId: vendor.id, kind: 'SERVICE', description: service.title },
      points: pointsFor(service.priceMinor),
    });
    if (status === 'CANCELLED') {
      // Cancelled well ahead of the slot → full refund (> 2 h before). Partner cancellations are
      // always refunded too.
      const cancelMs = Math.min(scheduledMs - 3 * HOUR_MS, createdMs + rng.int(1, 6) * HOUR_MS);
      booking.paymentStatus = 'REFUNDED';
      booking.updatedAt = iso(Math.max(createdMs + MIN_MS, cancelMs));
      booking.cancelledAt = booking.updatedAt;
      booking.cancelledBy = tl.chance(0.2) ? 'PARTNER' : 'DRIVER';
      booking.refundedMinor = service.priceMinor;
      events.push({
        at: Math.max(createdMs + MIN_MS, cancelMs),
        seq: seq++,
        userId,
        amountMinor: service.priceMinor,
        type: 'REFUND',
        description: `Refund · ${service.title}`,
        reference: { kind: 'BOOKING', id },
        ledger: { vendorId: vendor.id, kind: 'REFUND', description: `Refund · ${service.title}` },
        points: -pointsFor(service.priceMinor),
      });
    }
    bookings.push(booking);
  };

  for (let d = HISTORY_DAYS; d >= 1; d--) {
    const dayStart = todayStart - d * DAY_MS;
    const growth = 0.6 + 0.8 * (1 - d / HISTORY_DAYS);
    const count = Math.round(rng.int(3, 6) * growth);
    for (let k = 0; k < count && bookable.length > 0; k++) {
      const service = rng.weighted(bookable, bookWeights);
      const isDemo = !!demoDriver && d >= 2 && service.priceMinor <= 3_000_00 && rng.chance(0.08);
      const userId = isDemo && demoDriver ? demoDriver.id : pickCustomer();
      const scheduledMs = dayStart + rng.int(18, 38) * 30 * MIN_MS;
      const createdMs = scheduledMs - rng.int(4, 72) * HOUR_MS;
      if (scheduledMs > nowMs - 3 * HOUR_MS) continue;
      const cancelled = rng.chance(0.1) && !isDemo;
      pushBooking(`past:${d}:${k}`, service, userId, scheduledMs, createdMs, cancelled ? 'CANCELLED' : 'COMPLETED');
    }
  }
  // Upcoming, already-paid bookings so partner inboxes have work (the demo partner gets more).
  const approvedPartners = partnerVendors.filter((v) => v.status === 'APPROVED');
  for (const vendor of approvedPartners) {
    const own = bookable.filter((s) => s.vendorId === vendor.id);
    const n = vendor.id === demoPartnerVendor?.id ? 5 : rng.int(1, 2);
    for (let k = 0; k < n && own.length > 0; k++) {
      const service = rng.pick(own);
      const scheduledMs = todayStart + rng.int(1, 6) * DAY_MS + rng.int(18, 38) * 30 * MIN_MS;
      const createdMs = nowMs - rng.int(1, 40) * HOUR_MS;
      pushBooking(`upcoming:${vendor.id}:${k}`, service, pickCustomer(), scheduledMs, createdMs, 'CONFIRMED');
    }
  }

  // --- reviews of completed bookings (and the ratings they feed) ---------------
  const serviceReviews = attachServiceReviews(seed, nowMs, bookings, services, demoDriver?.id);
  for (const vendor of partnerVendors) vendor.rating = ratingFromServices(services.filter((s) => s.vendorId === vendor.id));

  // --- replay money events per user (chronological) -------------------------
  events.sort((a, b) => a.at - b.at || a.seq - b.seq);
  const walletState = new Map<string, { balance: number; points: number; updatedAt: number }>();
  const walletTransactions: SeedWalletTransaction[] = [];
  const ledger: LedgerEntry[] = [];
  const breakdownByRef = new Map<string, ReturnType<typeof breakdownFor>>();
  let txnSeq = 0;
  const addTxn = (userId: string, rawAt: number, type: WalletTxnType, signed: number, description: string, reference: WalletTransaction['reference']) => {
    const st = walletState.get(userId) ?? { balance: 0, points: 0, updatedAt: 0 };
    // Strictly increasing per user so createdAt order == replay order.
    const at = Math.max(rawAt, st.updatedAt + 1000);
    st.balance += signed;
    st.updatedAt = at;
    walletState.set(userId, st);
    const txn: SeedWalletTransaction = {
      id: sid(seed, 'wallet-txn', String(txnSeq++)),
      userId,
      type,
      amountMinor: signed,
      currency: 'INR',
      description,
      balanceAfterMinor: st.balance,
      createdAt: iso(at),
    };
    if (reference) txn.reference = reference;
    walletTransactions.push(txn);
    return st;
  };
  const topUp = (userId: string, at: number, amount: number) => {
    const method = rng.pick(METHODS);
    const txnId = sid(seed, 'top-up', `${userId}:${at}:${amount}`);
    addTxn(userId, at, 'TOP_UP', amount, `Wallet top-up · ${method}`, { kind: 'TOP_UP', id: txnId });
  };

  for (const e of events) {
    const isDemo = e.userId === demoDriver?.id;
    const st = walletState.get(e.userId) ?? { balance: 0, points: 0, updatedAt: 0 };
    walletState.set(e.userId, st);
    if (e.type !== 'REFUND') {
      let n = 0;
      while (st.balance < e.amountMinor) {
        const needed = e.amountMinor - st.balance;
        const steps = isDemo ? DEMO_TOP_UP_STEPS_INR : TOP_UP_STEPS_INR;
        const step = steps.find((s) => toMinor(s) >= needed) ?? steps[steps.length - 1]!;
        const amount = Math.min(MAX_TOP_UP_MINOR, toMinor(step));
        topUp(e.userId, e.at - (5 - Math.min(4, n++)) * MIN_MS, amount);
      }
    }
    const signed = e.type === 'REFUND' ? e.amountMinor : -e.amountMinor;
    addTxn(e.userId, e.at, e.type, signed, e.description, e.reference);
    st.points = Math.max(0, st.points + e.points);
    if (e.ledger) {
      const vendor = allVendors.get(e.ledger.vendorId);
      if (!vendor) continue;
      const refKey = `${e.reference.id}`;
      let b: ReturnType<typeof breakdownFor>;
      if (e.ledger.kind === 'REFUND') {
        const orig = breakdownByRef.get(refKey) ?? breakdownFor(vendor, e.amountMinor);
        b = { grossMinor: -orig.grossMinor, ratePct: orig.ratePct, commissionMinor: -orig.commissionMinor, taxOnCommissionMinor: -orig.taxOnCommissionMinor, netMinor: -orig.netMinor };
      } else {
        b = breakdownFor(vendor, e.amountMinor);
        if (e.ledger.kind === 'SERVICE') breakdownByRef.set(refKey, b);
      }
      ledger.push({
        id: sid(seed, 'ledger', `${e.ledger.kind}:${e.reference.id}`),
        vendorId: vendor.id,
        kind: e.ledger.kind,
        referenceId: e.reference.id,
        description: e.ledger.description,
        grossMinor: b.grossMinor,
        commissionMinor: b.commissionMinor,
        taxOnCommissionMinor: b.taxOnCommissionMinor,
        netMinor: b.netMinor,
        currency: 'INR',
        occurredAt: iso(e.at),
      });
    }
  }

  // Demo driver ends on exactly ₹1,500 with a final top-up (balance before it is < ₹1,000).
  if (demoDriver) {
    const st = walletState.get(demoDriver.id) ?? { balance: 0, points: 0, updatedAt: nowMs };
    walletState.set(demoDriver.id, st);
    const lastAt = walletTransactions.filter((t) => t.userId === demoDriver.id).reduce((m, t) => Math.max(m, Date.parse(t.createdAt)), 0);
    const missing = DEMO_DRIVER_BALANCE_MINOR - st.balance;
    if (missing > 0) topUp(demoDriver.id, Math.max(lastAt + 10 * MIN_MS, nowMs - 20 * HOUR_MS), missing);
    st.points += 50; // welcome bonus
  }

  const wallets: Wallet[] = [...walletState.entries()]
    .map(([userId, st]) => ({ userId, balanceMinor: st.balance, currency: 'INR' as const, rewardPoints: st.points, updatedAt: iso(st.updatedAt) }))
    .sort((a, b) => a.userId.localeCompare(b.userId));

  walletTransactions.reverse().sort((a, b) => b.createdAt.localeCompare(a.createdAt)); // stable: ties keep reverse insertion
  ledger.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.id.localeCompare(b.id));
  sessions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  bookings.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return {
    partnerVendors,
    partnerUser,
    customers,
    services,
    wallets,
    walletTransactions,
    sessions,
    bookings,
    serviceReviews,
    ledger,
    payouts: buildPayouts(ledger, nowMs),
  };
}

/** Plan + category defaults for the 10 charging networks. */
export function chargingPartnerFields(code: string, plans: Record<string, { plan: Vendor['commissionPlan']; rateOverridePct?: number }>): Pick<Vendor, 'categories' | 'commissionPlan' | 'commissionRateOverridePct' | 'serviceCount'> {
  const p = plans[code];
  return { categories: ['CHARGING_NETWORK'], commissionPlan: p?.plan ?? 'STARTER', commissionRateOverridePct: p?.rateOverridePct ?? null, serviceCount: 0 };
}


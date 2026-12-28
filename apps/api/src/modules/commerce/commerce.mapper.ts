import {
  type ChargingSession,
  type LedgerEntry,
  type PartnerService,
  type Payout,
  type PayoutAccount,
  type ServiceBooking,
  type ServiceReview,
  type Wallet,
  type WalletTransaction,
} from '@echargex/shared';
import {
  type ChargingSessionRow,
  type LedgerEntryRow,
  type PartnerServiceRow,
  type PayoutRow,
  type ServiceBookingRow,
  type ServiceReviewRow,
  type VendorPayoutAccountRow,
  type WalletRow,
  type WalletTransactionRow,
} from '../../database/schema';
import { round } from '../stations/stations.mapper';
import { readMeter } from './money';

const iso = (d: Date | null | undefined): string | undefined => (d ? d.toISOString() : undefined);

export const toWallet = (w: WalletRow): Wallet => ({
  userId: w.userId,
  balanceMinor: w.balanceMinor,
  currency: w.currency,
  rewardPoints: w.rewardPoints,
  updatedAt: w.updatedAt.toISOString(),
});

export const toWalletTransaction = (t: WalletTransactionRow): WalletTransaction => ({
  id: t.id,
  type: t.type,
  amountMinor: t.amountMinor,
  currency: t.currency,
  description: t.description,
  ...(t.referenceKind && t.referenceId ? { reference: { kind: t.referenceKind, id: t.referenceId } } : {}),
  balanceAfterMinor: t.balanceAfterMinor,
  createdAt: t.createdAt.toISOString(),
});

export function toPartnerService(
  s: PartnerServiceRow,
  vendor: { name: string; brandColor: string },
  distanceM?: number | null,
): PartnerService {
  return {
    id: s.id,
    vendorId: s.vendorId,
    vendorName: vendor.name,
    vendorBrandColor: vendor.brandColor,
    category: s.category,
    title: s.title,
    description: s.description,
    priceMinor: s.priceMinor,
    currency: s.currency,
    durationMinutes: s.durationMinutes ?? undefined,
    serviceArea: s.serviceArea,
    location: s.lat !== null && s.lng !== null ? { lat: s.lat, lng: s.lng } : undefined,
    distanceKm: typeof distanceM === 'number' ? round(distanceM / 1000, 1) : undefined,
    photoUrl: s.photoUrl ?? undefined,
    rating: { average: round(s.ratingAvg, 1), count: s.ratingCount },
    isPublished: s.isPublished,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

/** Maps a session row; CHARGING sessions get live meter values computed at `now` (capped by `balanceMinor`). */
export function toChargingSession(
  s: ChargingSessionRow,
  now: Date,
  speedup: number,
  balanceMinor: number,
): ChargingSession {
  const live = s.status === 'CHARGING' ? readMeter(s, now, speedup, balanceMinor) : undefined;
  const socGainedPct = live ? live.socGainedPct : (s.socGainedPct ?? undefined);
  return {
    id: s.id,
    userId: s.userId,
    stationId: s.stationId,
    stationName: s.stationName,
    vendorId: s.vendorId,
    vendorName: s.vendorName,
    connectorId: s.connectorId,
    connectorType: s.connectorType,
    evseId: s.evseId,
    maxPowerKw: s.maxPowerKw,
    status: s.status,
    reservedMinutes: s.reservedMinutes,
    reservedUntil: iso(s.reservedUntil),
    startedAt: iso(s.startedAt),
    endedAt: iso(s.endedAt),
    energyKwh: live?.energyKwh ?? s.energyKwh,
    durationMinutes: live?.durationMinutes ?? s.durationMinutes,
    ...(socGainedPct === undefined ? {} : { socGainedPct }),
    tariff: s.tariff,
    cost: live?.cost ?? s.cost,
    currency: s.currency,
    paymentStatus: s.paymentStatus,
    createdAt: s.createdAt.toISOString(),
    updatedAt: s.updatedAt.toISOString(),
  };
}

export const toServiceReview = (r: ServiceReviewRow): ServiceReview => ({
  id: r.id,
  serviceId: r.serviceId,
  bookingId: r.bookingId,
  vendorId: r.vendorId,
  authorName: r.authorName,
  rating: r.rating,
  ...(r.comment ? { comment: r.comment } : {}),
  createdAt: r.createdAt.toISOString(),
});

export const toServiceBooking = (
  b: ServiceBookingRow,
  vendorName: string,
  userName: string,
  review?: ServiceReviewRow | null,
): ServiceBooking => ({
  id: b.id,
  serviceId: b.serviceId,
  serviceTitle: b.serviceTitle,
  category: b.category,
  vendorId: b.vendorId,
  vendorName,
  userId: b.userId,
  userName,
  scheduledAt: b.scheduledAt.toISOString(),
  address: b.address ?? undefined,
  notes: b.notes ?? undefined,
  status: b.status,
  amountMinor: b.amountMinor,
  currency: b.currency,
  paymentStatus: b.paymentStatus,
  ...(b.startedAt ? { startedAt: b.startedAt.toISOString() } : {}),
  ...(b.completedAt ? { completedAt: b.completedAt.toISOString() } : {}),
  ...(b.cancelledAt ? { cancelledAt: b.cancelledAt.toISOString() } : {}),
  ...(b.cancelledBy ? { cancelledBy: b.cancelledBy } : {}),
  ...(b.refundedMinor !== null ? { refundedMinor: b.refundedMinor } : {}),
  ...(review ? { review: toServiceReview(review) } : {}),
  createdAt: b.createdAt.toISOString(),
  updatedAt: b.updatedAt.toISOString(),
});

export const toLedgerEntry = (l: LedgerEntryRow): LedgerEntry => ({
  id: l.id,
  vendorId: l.vendorId,
  kind: l.kind,
  referenceId: l.referenceId,
  description: l.description,
  grossMinor: l.grossMinor,
  commissionMinor: l.commissionMinor,
  taxOnCommissionMinor: l.taxOnCommissionMinor,
  netMinor: l.netMinor,
  currency: l.currency,
  occurredAt: l.occurredAt.toISOString(),
});

export const toPayout = (p: PayoutRow): Payout => ({
  id: p.id,
  vendorId: p.vendorId,
  amountMinor: p.amountMinor,
  currency: p.currency,
  status: p.status,
  periodFrom: p.periodFrom.toISOString(),
  periodTo: p.periodTo.toISOString(),
  paidAt: iso(p.paidAt),
  reference: p.reference ?? undefined,
});

/** Display-safe payout destination (the full account number / UPI id is never stored). */
export const toPayoutAccount = (a: VendorPayoutAccountRow): PayoutAccount => ({
  vendorId: a.vendorId,
  method: a.method,
  accountHolderName: a.accountHolderName,
  ...(a.bankAccountLast4 ? { bankAccountLast4: a.bankAccountLast4 } : {}),
  ...(a.ifsc ? { ifsc: a.ifsc } : {}),
  ...(a.bankName ? { bankName: a.bankName } : {}),
  ...(a.upiIdMasked ? { upiIdMasked: a.upiIdMasked } : {}),
  status: a.status,
  updatedAt: a.updatedAt.toISOString(),
});

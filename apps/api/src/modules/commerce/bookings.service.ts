import {
  type BookingStatus,
  type CreateBookingRequest,
  type Paginated,
  type ServiceBooking,
  type UpdateBookingStatusRequest,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { toPage } from '../../common/dto/pagination.dto';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { partnerServices, serviceBookings, users, vendors, type ServiceBookingRow } from '../../database/schema';
import { toServiceBooking } from './commerce.mapper';
import { LedgerService } from './ledger.service';
import { BOOKING_MAX_AHEAD_MS, BOOKING_MIN_LEAD_MS, isRefundable, rewardPointsFor } from './money';
import { WalletService } from './wallet.service';

/** Partner-side transitions. CONFIRMED is only ever set at creation. */
const PARTNER_TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  CONFIRMED: ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};
const OPEN = sql`${serviceBookings.status} IN ('CONFIRMED', 'IN_PROGRESS')`;
const human = (s: string) => s.toLowerCase().replace('_', ' ');

@Injectable()
export class BookingsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly wallet: WalletService,
    private readonly ledger: LedgerService,
  ) {}

  /** Books a published service: debits the wallet, adds reward points and writes the partner ledger row atomically. */
  async create(user: AuthUser, req: CreateBookingRequest): Promise<ServiceBooking> {
    const scheduledAt = new Date(req.scheduledAt);
    const t = scheduledAt.getTime();
    const now = Date.now();
    if (Number.isNaN(t) || t < now + BOOKING_MIN_LEAD_MS || t > now + BOOKING_MAX_AHEAD_MS)
      throw Errors.validation('Request validation failed', [
        { field: 'scheduledAt', message: 'scheduledAt must be at least 30 minutes and at most 90 days ahead' },
      ]);
    return this.db.transaction(async (tx) => {
      const [hit] = await tx
        .select({ s: partnerServices, v: vendors })
        .from(partnerServices)
        .innerJoin(vendors, eq(vendors.id, partnerServices.vendorId))
        .where(eq(partnerServices.id, req.serviceId));
      if (!hit || !hit.s.isPublished || hit.v.status !== 'APPROVED') throw Errors.notFound('Service', req.serviceId);
      if (user.role === 'VENDOR_ADMIN' && user.vendorId === hit.v.id)
        throw Errors.forbidden("You can't book your own business's services");
      const wallet = await this.wallet.lock(tx, user.id);
      if (wallet.balanceMinor < hit.s.priceMinor) throw Errors.insufficientFunds(hit.s.priceMinor, wallet.balanceMinor);
      const id = randomUUID();
      const [row] = await tx
        .insert(serviceBookings)
        .values({
          id,
          serviceId: hit.s.id,
          serviceTitle: hit.s.title,
          category: hit.s.category,
          vendorId: hit.v.id,
          userId: user.id,
          scheduledAt,
          address: req.address || null,
          notes: req.notes || null,
          amountMinor: hit.s.priceMinor,
          currency: hit.s.currency,
        })
        .returning();
      await this.wallet.post(tx, wallet, {
        type: 'SERVICE_PAYMENT',
        amountMinor: -hit.s.priceMinor,
        description: `${hit.s.title} · ${hit.v.name}`,
        reference: { kind: 'BOOKING', id },
        rewardPointsDelta: rewardPointsFor(hit.s.priceMinor),
      });
      if (hit.s.priceMinor > 0)
        await this.ledger.record(tx, hit.v, {
          kind: 'SERVICE',
          referenceId: id,
          description: hit.s.title,
          grossMinor: hit.s.priceMinor,
          currency: hit.s.currency,
        });
      return this.toDto(tx, row!);
    });
  }

  /** Driver cancellation of a CONFIRMED booking: full refund when more than 2 hours before `scheduledAt`. */
  async cancel(userId: string, id: string): Promise<ServiceBooking> {
    return this.db.transaction(async (tx) => {
      const [b] = await tx
        .select()
        .from(serviceBookings)
        .where(and(eq(serviceBookings.id, id), eq(serviceBookings.userId, userId)))
        .for('update');
      if (!b) throw Errors.notFound('Booking', id);
      if (b.status !== 'CONFIRMED')
        throw Errors.conflict(
          b.status === 'CANCELLED' ? 'This booking is already cancelled.' : 'This booking can no longer be cancelled.',
        );
      const refunded = isRefundable(b.scheduledAt, new Date()) && (await this.refund(tx, b));
      const [row] = await tx
        .update(serviceBookings)
        .set({ status: 'CANCELLED', ...(refunded ? { paymentStatus: 'REFUNDED' as const } : {}) })
        .where(eq(serviceBookings.id, id))
        .returning();
      return this.toDto(tx, row!);
    });
  }

  /** Partner workflow. Cancelling on the partner side always refunds the driver. */
  async updateStatusForVendor(vendorId: string, id: string, req: UpdateBookingStatusRequest): Promise<ServiceBooking> {
    return this.db.transaction(async (tx) => {
      const [b] = await tx
        .select()
        .from(serviceBookings)
        .where(and(eq(serviceBookings.id, id), eq(serviceBookings.vendorId, vendorId)))
        .for('update');
      if (!b) throw Errors.notFound('Booking', id);
      if (!PARTNER_TRANSITIONS[b.status].includes(req.status))
        throw Errors.conflict(`A ${human(b.status)} booking can't be marked ${human(req.status)}.`);
      const refunded = req.status === 'CANCELLED' && (await this.refund(tx, b));
      const [row] = await tx
        .update(serviceBookings)
        .set({ status: req.status, ...(refunded ? { paymentStatus: 'REFUNDED' as const } : {}) })
        .where(eq(serviceBookings.id, id))
        .returning();
      return this.toDto(tx, row!);
    });
  }

  async listForUser(userId: string, page: number, pageSize: number): Promise<Paginated<ServiceBooking>> {
    const rows = await this.db
      .select({
        b: serviceBookings,
        vendorName: vendors.name,
        userName: users.name,
        total: sql<number>`(count(*) OVER ())::int`,
      })
      .from(serviceBookings)
      .innerJoin(vendors, eq(vendors.id, serviceBookings.vendorId))
      .innerJoin(users, eq(users.id, serviceBookings.userId))
      .where(eq(serviceBookings.userId, userId))
      .orderBy(desc(serviceBookings.createdAt), desc(serviceBookings.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    let total = rows[0]?.total;
    if (total === undefined) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(serviceBookings)
        .where(eq(serviceBookings.userId, userId));
      total = c?.n ?? 0;
    }
    return toPage(
      rows.map((r) => toServiceBooking(r.b, r.vendorName, r.userName)),
      page,
      pageSize,
      total,
    );
  }

  /** Open jobs first (soonest first), then history (newest first). */
  async listForVendor(vendorId: string, status?: BookingStatus): Promise<ServiceBooking[]> {
    const rows = await this.db
      .select({ b: serviceBookings, vendorName: vendors.name, userName: users.name })
      .from(serviceBookings)
      .innerJoin(vendors, eq(vendors.id, serviceBookings.vendorId))
      .innerJoin(users, eq(users.id, serviceBookings.userId))
      .where(and(eq(serviceBookings.vendorId, vendorId), status ? eq(serviceBookings.status, status) : undefined))
      .orderBy(
        sql`(${OPEN}) DESC`,
        sql`CASE WHEN ${OPEN} THEN ${serviceBookings.scheduledAt} END ASC`,
        desc(serviceBookings.scheduledAt),
        desc(serviceBookings.id),
      )
      .limit(500);
    return rows.map((r) => toServiceBooking(r.b, r.vendorName, r.userName));
  }

  /** Wallet REFUND (+ points taken back) and a negated REFUND ledger row. Returns whether money moved. */
  private async refund(tx: Executor, b: ServiceBookingRow): Promise<boolean> {
    if (b.paymentStatus !== 'PAID' || b.amountMinor <= 0) return false;
    const wallet = await this.wallet.lock(tx, b.userId);
    await this.wallet.post(tx, wallet, {
      type: 'REFUND',
      amountMinor: b.amountMinor,
      description: `Refund · ${b.serviceTitle}`,
      reference: { kind: 'BOOKING', id: b.id },
      rewardPointsDelta: -rewardPointsFor(b.amountMinor),
    });
    await this.ledger.reverse(tx, b.id, `Refund · ${b.serviceTitle}`);
    return true;
  }

  private async toDto(tx: Executor, b: ServiceBookingRow): Promise<ServiceBooking> {
    const [names] = await tx
      .select({ vendorName: vendors.name, userName: users.name })
      .from(vendors)
      .innerJoin(users, eq(users.id, b.userId))
      .where(eq(vendors.id, b.vendorId));
    return toServiceBooking(b, names?.vendorName ?? '', names?.userName ?? '');
  }
}

import {
  MIN_SESSION_BALANCE_MINOR,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  type ChargingSession,
  type ConnectorStatus,
  type Paginated,
  type StartSessionRequest,
  type Tariff,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { Errors } from '../../common/errors/app.exception';
import { toPage } from '../../common/dto/pagination.dto';
import { AppConfigService } from '../../config/app-config.service';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import {
  chargingSessions,
  connectorStatusEvents,
  connectors,
  stations,
  vehicles,
  vendors,
  wallets,
  type ChargingSessionRow,
} from '../../database/schema';
import { toChargingSession } from './commerce.mapper';
import { LedgerService } from './ledger.service';
import { payableAtStop, readMeter, reservationOnlyCost, rewardPointsFor } from './money';
import { WalletService } from './wallet.service';

const ACTIVE = ['RESERVED', 'CHARGING'] as const;

/**
 * Reserve → charge → pay (same rules as the mobile demo backend):
 *  - creating needs ≥ MIN_SESSION_BALANCE_MINOR (and ≥ the reservation fee); the non-refundable reservation
 *    fee is charged up front (RESERVATION_FEE wallet txn + RESERVATION ledger row);
 *  - stop charges `total − reservation fee` (CHARGING_PAYMENT + CHARGING ledger row) and awards points on the total;
 *  - cancel / expiry → CANCELLED (fee kept), connector freed.
 * Connector rows are locked (FOR UPDATE) for every transition; partial unique indexes guarantee one live
 * session per driver and per connector even under races. Energy is simulated (`simulateEnergyKwh`, sped
 * up by DEMO_CHARGING_SPEEDUP) until a CPO session feed (OCPP/OCPI) exists.
 */
@Injectable()
export class SessionsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly config: AppConfigService,
    private readonly wallet: WalletService,
    private readonly ledger: LedgerService,
  ) {}

  private get speedup(): number {
    return this.config.get('DEMO_CHARGING_SPEEDUP');
  }

  private async balanceOf(executor: Executor, userId: string): Promise<number> {
    const [w] = await executor.select({ b: wallets.balanceMinor }).from(wallets).where(eq(wallets.userId, userId));
    return w?.b ?? 0;
  }

  private async map(executor: Executor, row: ChargingSessionRow, now = new Date()): Promise<ChargingSession> {
    const balance = row.status === 'CHARGING' ? await this.balanceOf(executor, row.userId) : 0;
    return toChargingSession(row, now, this.speedup, balance);
  }

  async create(userId: string, req: StartSessionRequest): Promise<ChargingSession> {
    await this.expireDueReservations();
    const reserveMinutes = req.reserveMinutes ?? 0;
    return this.db.transaction(async (tx) => {
      const [active] = await tx
        .select({ id: chargingSessions.id })
        .from(chargingSessions)
        .where(and(eq(chargingSessions.userId, userId), inArray(chargingSessions.status, ACTIVE)));
      if (active) throw Errors.conflict('You already have an active charging session. Stop or cancel it first.');
      const [hit] = await tx
        .select({ c: connectors, s: stations, v: vendors })
        .from(connectors)
        .innerJoin(stations, eq(stations.id, connectors.stationId))
        .innerJoin(vendors, eq(vendors.id, stations.vendorId))
        .where(eq(connectors.id, req.connectorId))
        .for('update', { of: connectors });
      if (!hit) throw Errors.notFound('Connector', req.connectorId);
      if (!hit.s.isPublished || hit.v.status !== 'APPROVED')
        throw Errors.connectorUnavailable('This station is not accepting in-app sessions right now');
      if (hit.c.status !== 'AVAILABLE')
        throw Errors.connectorUnavailable(`Connector ${hit.c.evseId} is ${hit.c.status.toLowerCase()}`);

      const feeMinor = reserveMinutes * RESERVATION_FEE_PER_MINUTE_MINOR;
      const needed = Math.max(MIN_SESSION_BALANCE_MINOR, feeMinor);
      const wallet = await this.wallet.lock(tx, userId);
      if (wallet.balanceMinor < needed) throw Errors.insufficientFunds(needed, wallet.balanceMinor);

      const [vehicle] = await tx
        .select({ batteryKwh: vehicles.batteryKwh })
        .from(vehicles)
        .where(and(eq(vehicles.userId, userId), eq(vehicles.isPrimary, true)));
      const now = new Date();
      const tariff: Tariff = {
        currency: hit.c.currency,
        pricePerKwh: hit.c.pricePerKwh,
        ...(hit.c.pricePerMinute !== null ? { pricePerMinute: hit.c.pricePerMinute } : {}),
        ...(hit.c.sessionFee !== null ? { sessionFee: hit.c.sessionFee } : {}),
        ...(hit.c.idleFeePerMinute !== null ? { idleFeePerMinute: hit.c.idleFeePerMinute } : {}),
      };
      const reserving = reserveMinutes > 0;
      const id = randomUUID();
      const [row] = await tx
        .insert(chargingSessions)
        .values({
          id,
          userId,
          vendorId: hit.v.id,
          stationId: hit.s.id,
          connectorId: hit.c.id,
          stationName: hit.s.name,
          vendorName: hit.v.name,
          connectorType: hit.c.type,
          evseId: hit.c.evseId,
          maxPowerKw: hit.c.maxPowerKw,
          batteryKwh: vehicle?.batteryKwh ?? null,
          status: reserving ? 'RESERVED' : 'CHARGING',
          reservedMinutes: reserveMinutes,
          reservedUntil: reserving ? new Date(now.getTime() + reserveMinutes * 60_000) : null,
          startedAt: reserving ? null : now,
          tariff,
          cost: reservationOnlyCost(tariff, reserveMinutes),
          currency: hit.c.currency,
        })
        .returning();
      if (reserving) {
        // Non-refundable reservation fee, charged up front and credited to the partner.
        await this.wallet.post(tx, wallet, {
          type: 'RESERVATION_FEE',
          amountMinor: -feeMinor,
          description: `Reservation · ${hit.s.name}`,
          reference: { kind: 'SESSION', id },
        });
        await this.ledger.record(tx, hit.v, {
          kind: 'RESERVATION',
          referenceId: id,
          description: `Reservation fee · ${hit.s.name}`,
          grossMinor: feeMinor,
          currency: hit.c.currency,
        });
      }
      await this.setConnectorStatus(tx, hit.c.id, reserving ? 'RESERVED' : 'OCCUPIED', now);
      return this.map(tx, row!, now);
    });
  }

  async start(userId: string, id: string): Promise<ChargingSession> {
    await this.expireDueReservations(userId);
    return this.db.transaction(async (tx) => {
      const s = await this.lockOwn(tx, userId, id);
      if (s.status !== 'RESERVED')
        throw Errors.conflict(
          s.status === 'CANCELLED' ? 'This reservation has expired.' : 'Only a reserved session can be started.',
        );
      const [c] = await tx.select().from(connectors).where(eq(connectors.id, s.connectorId)).for('update');
      if (!c || !['RESERVED', 'AVAILABLE'].includes(c.status))
        throw Errors.connectorUnavailable(`Connector ${s.evseId} is ${c ? c.status.toLowerCase() : 'gone'}`);
      const now = new Date();
      await this.setConnectorStatus(tx, c.id, 'OCCUPIED', now);
      const [row] = await tx
        .update(chargingSessions)
        .set({ status: 'CHARGING', startedAt: now, updatedAt: now })
        .where(eq(chargingSessions.id, id))
        .returning();
      return this.map(tx, row!, now);
    });
  }

  /** Ends charging: final meter reading, wallet debit, partner ledger entry and reward points — atomically. */
  async stop(userId: string, id: string): Promise<ChargingSession> {
    return this.db.transaction(async (tx) => {
      const s = await this.lockOwn(tx, userId, id);
      if (s.status !== 'CHARGING') throw Errors.conflict('Only a charging session can be stopped.');
      const now = new Date();
      const wallet = await this.wallet.lock(tx, userId);
      // The meter is capped at what the (locked) balance can pay, so the wallet never goes negative.
      const meter = readMeter(s, now, this.speedup, wallet.balanceMinor);
      const payable = payableAtStop(meter.cost);
      const points = rewardPointsFor(meter.cost.totalMinor);
      if (payable > 0) {
        const [vendor] = await tx.select().from(vendors).where(eq(vendors.id, s.vendorId));
        if (!vendor) throw Errors.internal('Vendor of the session is missing');
        await this.wallet.post(tx, wallet, {
          type: 'CHARGING_PAYMENT',
          amountMinor: -payable,
          description: `Charging · ${s.stationName}`,
          reference: { kind: 'SESSION', id: s.id },
          rewardPointsDelta: points,
        });
        await this.ledger.record(tx, vendor, {
          kind: 'CHARGING',
          referenceId: s.id,
          description: `Charging ${meter.energyKwh.toFixed(2)} kWh · ${s.stationName}`,
          grossMinor: payable,
          currency: s.currency,
        });
      } else if (points > 0) {
        await this.wallet.addPoints(tx, wallet, points);
      }
      await this.releaseConnector(tx, s.connectorId, now);
      const [row] = await tx
        .update(chargingSessions)
        .set({
          status: 'COMPLETED',
          endedAt: now,
          energyKwh: meter.energyKwh,
          durationMinutes: meter.durationMinutes,
          socGainedPct: meter.socGainedPct ?? null,
          cost: meter.cost,
          totalMinor: meter.cost.totalMinor,
          paymentStatus: 'PAID',
          updatedAt: now,
        })
        .where(eq(chargingSessions.id, id))
        .returning();
      return this.map(tx, row!, now);
    });
  }

  /** Cancels a reservation; the reservation fee (charged at reserve time) is kept. */
  async cancel(userId: string, id: string): Promise<ChargingSession> {
    await this.expireDueReservations(userId);
    return this.db.transaction(async (tx) => {
      const s = await this.lockOwn(tx, userId, id);
      if (s.status === 'CHARGING') throw Errors.conflict('Charging has started — stop the session instead.');
      if (s.status !== 'RESERVED') throw Errors.conflict('This session is already closed.');
      return this.map(tx, await this.close(tx, s, new Date()));
    });
  }

  async get(userId: string, id: string): Promise<ChargingSession> {
    await this.expireDueReservations(userId);
    const [row] = await this.db
      .select()
      .from(chargingSessions)
      .where(and(eq(chargingSessions.id, id), eq(chargingSessions.userId, userId)));
    if (!row) throw Errors.notFound('Charging session', id);
    return this.map(this.db, row);
  }

  async active(userId: string): Promise<ChargingSession | null> {
    await this.expireDueReservations(userId);
    const [row] = await this.db
      .select()
      .from(chargingSessions)
      .where(and(eq(chargingSessions.userId, userId), inArray(chargingSessions.status, ACTIVE)))
      .orderBy(desc(chargingSessions.createdAt))
      .limit(1);
    return row ? this.map(this.db, row) : null;
  }

  async list(userId: string, page: number, pageSize: number): Promise<Paginated<ChargingSession>> {
    await this.expireDueReservations(userId);
    const rows = await this.db
      .select({ s: chargingSessions, total: sql<number>`(count(*) OVER ())::int` })
      .from(chargingSessions)
      .where(eq(chargingSessions.userId, userId))
      .orderBy(desc(chargingSessions.createdAt), desc(chargingSessions.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const now = new Date();
    const balance = await this.balanceOf(this.db, userId);
    let total = rows[0]?.total;
    if (total === undefined) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(chargingSessions)
        .where(eq(chargingSessions.userId, userId));
      total = c?.n ?? 0;
    }
    return toPage(
      rows.map((r) => toChargingSession(r.s, now, this.speedup, balance)),
      page,
      pageSize,
      total,
    );
  }

  /**
   * Lazily expires reservations whose hold time is over (→ CANCELLED, fee kept, connector freed), for one
   * driver or — before taking a connector — for everyone.
   */
  async expireDueReservations(userId?: string): Promise<void> {
    const due = await this.db
      .select({ id: chargingSessions.id })
      .from(chargingSessions)
      .where(
        and(
          eq(chargingSessions.status, 'RESERVED'),
          lt(chargingSessions.reservedUntil, new Date()),
          userId ? eq(chargingSessions.userId, userId) : undefined,
        ),
      )
      .limit(500);
    for (const { id } of due) {
      await this.db.transaction(async (tx) => {
        const [s] = await tx.select().from(chargingSessions).where(eq(chargingSessions.id, id)).for('update');
        if (s?.status === 'RESERVED') await this.close(tx, s, s.reservedUntil ?? new Date());
      });
    }
  }

  /** RESERVED → CANCELLED. The reservation fee was paid at reserve time, so the session counts as PAID. */
  private async close(tx: Executor, s: ChargingSessionRow, endedAt: Date): Promise<ChargingSessionRow> {
    const now = new Date();
    await this.releaseConnector(tx, s.connectorId, now);
    const [row] = await tx
      .update(chargingSessions)
      .set({ status: 'CANCELLED', endedAt, paymentStatus: 'PAID', updatedAt: now })
      .where(eq(chargingSessions.id, s.id))
      .returning();
    return row!;
  }

  private async lockOwn(tx: Executor, userId: string, id: string): Promise<ChargingSessionRow> {
    const [s] = await tx
      .select()
      .from(chargingSessions)
      .where(and(eq(chargingSessions.id, id), eq(chargingSessions.userId, userId)))
      .for('update');
    if (!s) throw Errors.notFound('Charging session', id);
    return s;
  }

  /** Frees a connector held by a session (manual OUT_OF_SERVICE / FAULTED states set meanwhile are kept). */
  private async releaseConnector(tx: Executor, connectorId: string, at: Date): Promise<void> {
    const [c] = await tx.select().from(connectors).where(eq(connectors.id, connectorId)).for('update');
    if (c && (c.status === 'RESERVED' || c.status === 'OCCUPIED'))
      await this.setConnectorStatus(tx, connectorId, 'AVAILABLE', at);
  }

  private async setConnectorStatus(
    tx: Executor,
    connectorId: string,
    status: ConnectorStatus,
    at: Date,
  ): Promise<void> {
    await tx.update(connectors).set({ status, lastStatusAt: at }).where(eq(connectors.id, connectorId));
    await tx.insert(connectorStatusEvents).values({ connectorId, status, source: 'SYSTEM', occurredAt: at });
  }
}

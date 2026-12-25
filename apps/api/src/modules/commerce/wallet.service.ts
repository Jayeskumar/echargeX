import {
  type TopUpRequest,
  type TopUpResult,
  type Paginated,
  type Wallet,
  type WalletTransaction,
} from '@echargex/shared';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { desc, eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { Errors } from '../../common/errors/app.exception';
import { toPage } from '../../common/dto/pagination.dto';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { walletTransactions, wallets, type WalletRow, type WalletTransactionRow } from '../../database/schema';
import { toWallet, toWalletTransaction } from './commerce.mapper';
import { PAYMENT_PROVIDER, type PaymentProvider } from './payment-provider';

export interface WalletPosting {
  type: WalletTransactionRow['type'];
  /** Signed minor units. */
  amountMinor: number;
  description: string;
  reference?: { kind: 'SESSION' | 'BOOKING' | 'TOP_UP'; id: string };
  paymentMethod?: WalletTransactionRow['paymentMethod'];
  paymentReference?: string;
  rewardPointsDelta?: number;
  id?: string;
}

/**
 * Wallet ledger. Every balance change goes through {@link post} inside the caller's transaction, on a
 * wallet row locked with {@link lock} (SELECT … FOR UPDATE), and appends a transaction with the
 * resulting balance — so the balance always equals the sum of its transactions.
 */
@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    @Inject(PAYMENT_PROVIDER) private readonly payments: PaymentProvider,
  ) {}

  /** Creates the wallet on first use and locks it for the rest of the transaction. */
  async lock(tx: Executor, userId: string): Promise<WalletRow> {
    await tx.insert(wallets).values({ userId }).onConflictDoNothing();
    const [w] = await tx.select().from(wallets).where(eq(wallets.userId, userId)).for('update');
    if (!w) throw Errors.notFound('Wallet');
    return w;
  }

  async post(
    tx: Executor,
    wallet: WalletRow,
    p: WalletPosting,
  ): Promise<{ wallet: WalletRow; transaction: WalletTransactionRow }> {
    const balanceAfter = wallet.balanceMinor + p.amountMinor;
    const [updated] = await tx
      .update(wallets)
      .set({
        balanceMinor: balanceAfter,
        rewardPoints: Math.max(0, wallet.rewardPoints + (p.rewardPointsDelta ?? 0)),
        updatedAt: new Date(),
      })
      .where(eq(wallets.userId, wallet.userId))
      .returning();
    const [transaction] = await tx
      .insert(walletTransactions)
      .values({
        id: p.id ?? randomUUID(),
        userId: wallet.userId,
        type: p.type,
        amountMinor: p.amountMinor,
        currency: wallet.currency,
        description: p.description,
        referenceKind: p.reference?.kind ?? null,
        referenceId: p.reference?.id ?? null,
        balanceAfterMinor: balanceAfter,
        paymentMethod: p.paymentMethod ?? null,
        paymentReference: p.paymentReference ?? null,
      })
      .returning();
    return { wallet: updated!, transaction: transaction! };
  }

  /** Reward points without a money movement (e.g. a session fully covered by its reservation fee). */
  async addPoints(tx: Executor, wallet: WalletRow, points: number): Promise<void> {
    await tx
      .update(wallets)
      .set({ rewardPoints: Math.max(0, wallet.rewardPoints + points), updatedAt: new Date() })
      .where(eq(wallets.userId, wallet.userId));
  }

  async get(userId: string): Promise<Wallet> {
    await this.db.insert(wallets).values({ userId }).onConflictDoNothing();
    const [w] = await this.db.select().from(wallets).where(eq(wallets.userId, userId));
    if (!w) throw Errors.notFound('Wallet');
    return toWallet(w);
  }

  async transactions(userId: string, page: number, pageSize: number): Promise<Paginated<WalletTransaction>> {
    const rows = await this.db
      .select({ t: walletTransactions, total: sql<number>`(count(*) OVER ())::int` })
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId))
      .orderBy(desc(walletTransactions.createdAt), desc(walletTransactions.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    return toPage(
      rows.map((r) => toWalletTransaction(r.t)),
      page,
      pageSize,
      rows[0]?.total ?? (await this.count(userId)),
    );
  }

  private async count(userId: string): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(walletTransactions)
      .where(eq(walletTransactions.userId, userId));
    return r?.n ?? 0;
  }

  /** Charges the configured payment provider, then credits the wallet atomically. */
  async topUp(userId: string, req: TopUpRequest): Promise<TopUpResult> {
    const id = randomUUID();
    const charge = await this.payments.charge({
      userId,
      amountMinor: req.amountMinor,
      currency: 'INR',
      method: req.method,
    });
    if (charge.status !== 'SUCCEEDED') {
      this.logger.warn({ userId, provider: this.payments.name, reason: charge.failureReason }, 'top-up declined');
      throw Errors.validation(charge.failureReason ?? 'The payment was declined');
    }
    return this.db.transaction(async (tx) => {
      const wallet = await this.lock(tx, userId);
      const res = await this.post(tx, wallet, {
        id,
        type: 'TOP_UP',
        amountMinor: req.amountMinor,
        description: `Wallet top-up · ${req.method}`,
        reference: { kind: 'TOP_UP', id },
        paymentMethod: req.method,
        paymentReference: charge.reference,
      });
      return {
        wallet: toWallet(res.wallet),
        transaction: toWalletTransaction(res.transaction),
        paymentReference: charge.reference,
      };
    });
  }
}

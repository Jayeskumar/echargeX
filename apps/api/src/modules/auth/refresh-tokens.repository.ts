import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { refreshTokens, type RefreshTokenRow } from '../../database/schema';

export type RefreshTokenInsert = typeof refreshTokens.$inferInsert;

@Injectable()
export class RefreshTokensRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  withTransaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
    return this.db.transaction(fn);
  }

  async insert(values: RefreshTokenInsert, executor: Executor = this.db): Promise<string> {
    const [row] = await executor.insert(refreshTokens).values(values).returning({ id: refreshTokens.id });
    return row!.id;
  }

  async findById(id: string): Promise<RefreshTokenRow | undefined> {
    const [row] = await this.db.select().from(refreshTokens).where(eq(refreshTokens.id, id));
    return row;
  }

  /** Atomically marks an active token as rotated; false if it was already used/revoked (race or replay). */
  async claim(id: string, executor: Executor = this.db): Promise<boolean> {
    const rows = await executor
      .update(refreshTokens)
      .set({ revokedAt: new Date(), revokedReason: 'rotated' })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length > 0;
  }

  async setReplacedBy(id: string, replacedById: string, executor: Executor = this.db): Promise<void> {
    await executor.update(refreshTokens).set({ replacedById }).where(eq(refreshTokens.id, id));
  }

  async revokeFamily(familyId: string, reason: string, executor: Executor = this.db): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllForUser(userId: string, reason: string, executor: Executor = this.db): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: new Date(), revokedReason: reason })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}

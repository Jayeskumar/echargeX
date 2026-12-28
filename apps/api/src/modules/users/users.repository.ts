import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { favorites, serviceReviews, users, vehicles, type UserRow, type VehicleRow } from '../../database/schema';

/** Display name of anonymised (deleted) accounts. */
export const DELETED_USER_NAME = 'Deleted user';

export type UserInsert = typeof users.$inferInsert;
export type VehicleInsert = typeof vehicles.$inferInsert;

@Injectable()
export class UsersRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findActiveById(id: string, executor: Executor = this.db): Promise<UserRow | undefined> {
    const [row] = await executor
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)));
    return row;
  }

  async findActiveByEmail(email: string, executor: Executor = this.db): Promise<UserRow | undefined> {
    const [row] = await executor
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)));
    return row;
  }

  async emailExists(email: string, executor: Executor = this.db): Promise<boolean> {
    const [row] = await executor.select({ id: users.id }).from(users).where(eq(users.email, email));
    return !!row;
  }

  async insert(values: UserInsert, executor: Executor = this.db): Promise<UserRow> {
    const [row] = await executor.insert(users).values(values).returning();
    return row!;
  }

  async update(id: string, values: Partial<UserInsert>, executor: Executor = this.db): Promise<UserRow | undefined> {
    const [row] = await executor.update(users).set(values).where(eq(users.id, id)).returning();
    return row;
  }

  async countByRole(): Promise<Record<string, number>> {
    const rows = await this.db
      .select({ role: users.role, n: sql<number>`count(*)::int` })
      .from(users)
      .where(isNull(users.deletedAt))
      .groupBy(users.role);
    return Object.fromEntries(rows.map((r) => [r.role, r.n]));
  }

  // --- vehicles -----------------------------------------------------------

  async listVehicles(userId: string, executor: Executor = this.db): Promise<VehicleRow[]> {
    return executor.select().from(vehicles).where(eq(vehicles.userId, userId)).orderBy(asc(vehicles.createdAt));
  }

  async findVehicle(userId: string, id: string, executor: Executor = this.db): Promise<VehicleRow | undefined> {
    const [row] = await executor
      .select()
      .from(vehicles)
      .where(and(eq(vehicles.id, id), eq(vehicles.userId, userId)));
    return row;
  }

  async insertVehicle(values: VehicleInsert, executor: Executor = this.db): Promise<VehicleRow> {
    const [row] = await executor.insert(vehicles).values(values).returning();
    return row!;
  }

  async updateVehicle(id: string, values: Partial<VehicleInsert>, executor: Executor = this.db): Promise<VehicleRow> {
    const [row] = await executor.update(vehicles).set(values).where(eq(vehicles.id, id)).returning();
    return row!;
  }

  async clearPrimary(userId: string, exceptId: string | undefined, executor: Executor = this.db): Promise<void> {
    await executor
      .update(vehicles)
      .set({ isPrimary: false })
      .where(
        and(
          eq(vehicles.userId, userId),
          eq(vehicles.isPrimary, true),
          exceptId ? ne(vehicles.id, exceptId) : undefined,
        ),
      );
  }

  async deleteVehicle(id: string, executor: Executor = this.db): Promise<void> {
    await executor.delete(vehicles).where(eq(vehicles.id, id));
  }

  async deleteAllVehicles(userId: string, executor: Executor = this.db): Promise<void> {
    await executor.delete(vehicles).where(eq(vehicles.userId, userId));
  }

  // --- favorites ----------------------------------------------------------

  async favoriteIds(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ stationId: favorites.stationId })
      .from(favorites)
      .where(eq(favorites.userId, userId))
      .orderBy(desc(favorites.createdAt));
    return rows.map((r) => r.stationId);
  }

  async addFavorite(userId: string, stationId: string): Promise<void> {
    await this.db.insert(favorites).values({ userId, stationId }).onConflictDoNothing();
  }

  async removeFavorite(userId: string, stationId: string): Promise<void> {
    await this.db.delete(favorites).where(and(eq(favorites.userId, userId), eq(favorites.stationId, stationId)));
  }

  async deleteAllFavorites(userId: string, executor: Executor = this.db): Promise<void> {
    await executor.delete(favorites).where(eq(favorites.userId, userId));
  }

  /** Service reviews keep their rating but lose the author's display name (account deletion). */
  async anonymiseServiceReviews(userId: string, executor: Executor = this.db): Promise<void> {
    await executor
      .update(serviceReviews)
      .set({ authorName: DELETED_USER_NAME })
      .where(eq(serviceReviews.userId, userId));
  }
}

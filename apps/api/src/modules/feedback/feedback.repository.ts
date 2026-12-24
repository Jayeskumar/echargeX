import {
  type CreateIssueRequest,
  type CreateReviewRequest,
  type IssueReport,
  type IssueStatus,
  type Review,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { DRIZZLE, type Database, type Executor } from '../../database/database.types';
import { issues, reviews, stations, users, type IssueRow, type ReviewRow } from '../../database/schema';

export function toReview(row: ReviewRow, userName: string): Review {
  return {
    id: row.id,
    stationId: row.stationId,
    userId: row.userId,
    userName,
    rating: row.rating as Review['rating'],
    comment: row.comment ?? undefined,
    connectorType: row.connectorType ?? undefined,
    chargedSuccessfully: row.chargedSuccessfully ?? undefined,
    createdAt: row.createdAt.toISOString(),
    ...(row.vendorReplyMessage && row.vendorReplyAt
      ? { vendorReply: { message: row.vendorReplyMessage, createdAt: row.vendorReplyAt.toISOString() } }
      : {}),
  };
}

export function toIssue(row: IssueRow): IssueReport {
  return {
    id: row.id,
    stationId: row.stationId,
    connectorId: row.connectorId ?? undefined,
    userId: row.userId,
    category: row.category,
    description: row.description ?? undefined,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class FeedbackRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  /** One review per (user, station): repeat submissions update the existing review. */
  async upsertReview(tx: Executor, userId: string, stationId: string, input: CreateReviewRequest): Promise<ReviewRow> {
    const values = {
      rating: input.rating,
      comment: input.comment ?? null,
      connectorType: input.connectorType ?? null,
      chargedSuccessfully: input.chargedSuccessfully ?? null,
    };
    const [row] = await tx
      .insert(reviews)
      .values({ userId, stationId, ...values })
      .onConflictDoUpdate({ target: [reviews.userId, reviews.stationId], set: { ...values, updatedAt: new Date() } })
      .returning();
    return row!;
  }

  async recomputeStationRating(tx: Executor, stationId: string): Promise<void> {
    await tx.execute(sql`
      UPDATE ${stations} s SET
        rating_avg = COALESCE(agg.avg, 0),
        rating_count = COALESCE(agg.cnt, 0)
      FROM (SELECT round(avg(rating)::numeric, 1)::real AS avg, count(*)::int AS cnt FROM ${reviews} WHERE station_id = ${stationId}) agg
      WHERE s.id = ${stationId}`);
  }

  async listStationReviews(
    stationId: string,
    page: number,
    pageSize: number,
  ): Promise<{ items: Review[]; total: number }> {
    const rows = await this.db
      .select({ review: reviews, userName: users.name, total: sql<number>`(count(*) OVER ())::int` })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(reviews.stationId, stationId))
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    let total = rows[0]?.total ?? 0;
    if (!rows.length && page > 1) {
      const [c] = await this.db
        .select({ n: sql<number>`count(*)::int` })
        .from(reviews)
        .where(eq(reviews.stationId, stationId));
      total = c?.n ?? 0;
    }
    return { items: rows.map((r) => toReview(r.review, r.userName)), total };
  }

  async listVendorReviews(vendorId: string, limit = 500): Promise<Review[]> {
    const rows = await this.db
      .select({ review: reviews, userName: users.name })
      .from(reviews)
      .innerJoin(stations, eq(stations.id, reviews.stationId))
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(stations.vendorId, vendorId))
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(limit);
    return rows.map((r) => toReview(r.review, r.userName));
  }

  async findReview(
    id: string,
    executor: Executor = this.db,
  ): Promise<{ review: ReviewRow; userName: string; vendorId: string } | undefined> {
    const [row] = await executor
      .select({ review: reviews, userName: users.name, vendorId: stations.vendorId })
      .from(reviews)
      .innerJoin(stations, eq(stations.id, reviews.stationId))
      .innerJoin(users, eq(users.id, reviews.userId))
      .where(eq(reviews.id, id));
    return row;
  }

  async setReply(id: string, message: string): Promise<void> {
    await this.db
      .update(reviews)
      .set({ vendorReplyMessage: message, vendorReplyAt: new Date() })
      .where(eq(reviews.id, id));
  }

  async insertIssue(userId: string, stationId: string, input: CreateIssueRequest): Promise<IssueRow> {
    const [row] = await this.db
      .insert(issues)
      .values({
        userId,
        stationId,
        category: input.category,
        connectorId: input.connectorId ?? null,
        description: input.description ?? null,
      })
      .returning();
    return row!;
  }

  async listVendorIssues(vendorId: string, status?: IssueStatus): Promise<IssueReport[]> {
    const rows = await this.db
      .select({ issue: issues })
      .from(issues)
      .innerJoin(stations, eq(stations.id, issues.stationId))
      .where(and(eq(stations.vendorId, vendorId), status ? eq(issues.status, status) : undefined))
      .orderBy(desc(issues.createdAt), desc(issues.id))
      .limit(500);
    return rows.map((r) => toIssue(r.issue));
  }

  async updateVendorIssueStatus(vendorId: string, id: string, status: IssueStatus): Promise<IssueRow | undefined> {
    const owned = this.db
      .select({ id: issues.id })
      .from(issues)
      .innerJoin(stations, eq(stations.id, issues.stationId))
      .where(and(eq(issues.id, id), eq(stations.vendorId, vendorId)));
    const [row] = await this.db
      .update(issues)
      .set({ status, resolvedAt: status === 'RESOLVED' ? new Date() : null })
      .where(sql`${issues.id} IN (${owned})`)
      .returning();
    return row;
  }

  async countOpenIssues(vendorId?: string): Promise<number> {
    const [r] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(issues)
      .innerJoin(stations, eq(stations.id, issues.stationId))
      .where(and(sql`${issues.status} <> 'RESOLVED'`, vendorId ? eq(stations.vendorId, vendorId) : undefined));
    return r?.n ?? 0;
  }
}

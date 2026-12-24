import {
  type CreateIssueRequest,
  type CreateReviewRequest,
  type IssueReport,
  type IssueStatus,
  type Paginated,
  type Review,
} from '@echargex/shared';
import { Inject, Injectable } from '@nestjs/common';
import { type AuthUser } from '../../common/auth/principal';
import { Errors } from '../../common/errors/app.exception';
import { DRIZZLE, type Database } from '../../database/database.types';
import { StationsRepository } from '../stations/stations.repository';
import { VendorsRepository } from '../vendors/vendors.repository';
import { FeedbackRepository, toIssue, toReview } from './feedback.repository';

@Injectable()
export class FeedbackService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Database,
    private readonly repo: FeedbackRepository,
    private readonly stations: StationsRepository,
    private readonly vendors: VendorsRepository,
  ) {}

  private async assertPublic(stationId: string): Promise<void> {
    if (!(await this.stations.isPubliclyVisible(stationId))) throw Errors.notFound('Station', stationId);
  }

  async listStationReviews(stationId: string, page: number, pageSize: number): Promise<Paginated<Review>> {
    await this.assertPublic(stationId);
    const { items, total } = await this.repo.listStationReviews(stationId, page, pageSize);
    return { items, page, pageSize, total, hasMore: (page - 1) * pageSize + items.length < total };
  }

  /** Creates or updates the caller's review and recomputes station + vendor rating aggregates atomically. */
  async upsertReview(user: AuthUser, stationId: string, input: CreateReviewRequest): Promise<Review> {
    const owner = await this.stations.findOwner(stationId);
    if (!owner || !(await this.stations.isPubliclyVisible(stationId))) throw Errors.notFound('Station', stationId);
    if (user.vendorId && user.vendorId === owner.vendorId)
      throw Errors.forbidden('Vendors cannot review their own stations');
    const id = await this.db.transaction(async (tx) => {
      const row = await this.repo.upsertReview(tx, user.id, stationId, input);
      await this.repo.recomputeStationRating(tx, stationId);
      await this.vendors.recomputeRating(owner.vendorId, tx);
      return row.id;
    });
    const found = await this.repo.findReview(id);
    return toReview(found!.review, found!.userName);
  }

  async reportIssue(user: AuthUser, stationId: string, input: CreateIssueRequest): Promise<IssueReport> {
    await this.assertPublic(stationId);
    if (input.connectorId) {
      const connectors = await this.stations.findConnectors([stationId]);
      if (!connectors.some((c) => c.id === input.connectorId)) {
        throw Errors.validation('Request validation failed', [
          { field: 'connectorId', message: 'connector does not belong to this station' },
        ]);
      }
    }
    return toIssue(await this.repo.insertIssue(user.id, stationId, input));
  }

  listVendorReviews(vendorId: string): Promise<Review[]> {
    return this.repo.listVendorReviews(vendorId);
  }

  async replyToReview(vendorId: string, reviewId: string, message: string): Promise<Review> {
    const found = await this.repo.findReview(reviewId);
    if (!found || found.vendorId !== vendorId) throw Errors.notFound('Review', reviewId);
    await this.repo.setReply(reviewId, message);
    const updated = await this.repo.findReview(reviewId);
    return toReview(updated!.review, updated!.userName);
  }

  listVendorIssues(vendorId: string, status?: IssueStatus): Promise<IssueReport[]> {
    return this.repo.listVendorIssues(vendorId, status);
  }

  async updateIssueStatus(vendorId: string, id: string, status: IssueStatus): Promise<IssueReport> {
    const row = await this.repo.updateVendorIssueStatus(vendorId, id, status);
    if (!row) throw Errors.notFound('Issue', id);
    return toIssue(row);
  }

  countOpenIssues(vendorId?: string): Promise<number> {
    return this.repo.countOpenIssues(vendorId);
  }
}

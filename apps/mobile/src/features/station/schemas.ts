import { CONNECTOR_TYPES, ISSUE_CATEGORIES, type CreateIssueRequest, type CreateReviewRequest } from '@echargex/shared';
import { z } from 'zod';

export const REVIEW_COMMENT_MAX = 500;
export const ISSUE_DESCRIPTION_MAX = 1000;

/**
 * Review composer schema. Error messages are i18n keys in the `station` namespace
 * (translated by the form, which also passes `{ max }` for length errors).
 */
export const reviewSchema = z.object({
  rating: z.number({ error: 'review.ratingRequired' }).int().min(1, { error: 'review.ratingRequired' }).max(5),
  comment: z.string().trim().max(REVIEW_COMMENT_MAX, { error: 'review.commentTooLong' }),
  connectorType: z.enum(CONNECTOR_TYPES).optional(),
  chargedSuccessfully: z.boolean().optional(),
});

export type ReviewFormInput = z.input<typeof reviewSchema>;
export type ReviewFormValues = z.output<typeof reviewSchema>;

export const REVIEW_DEFAULTS: ReviewFormInput = { rating: 0, comment: '', connectorType: undefined, chargedSuccessfully: undefined };

export function toCreateReviewRequest(v: ReviewFormValues): CreateReviewRequest {
  const req: CreateReviewRequest = { rating: v.rating as CreateReviewRequest['rating'] };
  if (v.comment) req.comment = v.comment;
  if (v.connectorType) req.connectorType = v.connectorType;
  if (v.chargedSuccessfully !== undefined) req.chargedSuccessfully = v.chargedSuccessfully;
  return req;
}

export const issueSchema = z.object({
  category: z.enum(ISSUE_CATEGORIES, { error: 'report.categoryRequired' }),
  connectorId: z.string().optional(),
  description: z.string().trim().max(ISSUE_DESCRIPTION_MAX, { error: 'report.descriptionTooLong' }),
});

export type IssueFormInput = z.input<typeof issueSchema>;
export type IssueFormValues = z.output<typeof issueSchema>;

export function toCreateIssueRequest(v: IssueFormValues): CreateIssueRequest {
  const req: CreateIssueRequest = { category: v.category };
  if (v.connectorId) req.connectorId = v.connectorId;
  if (v.description) req.description = v.description;
  return req;
}

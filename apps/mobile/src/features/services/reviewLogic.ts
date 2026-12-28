import { SERVICE_REVIEW_COMMENT_MAX, type ServiceBooking, type ServiceReviewInput } from '@echargex/shared';
import { z } from 'zod';

export const STAR_VALUES = [1, 2, 3, 4, 5] as const;
export type StarValue = (typeof STAR_VALUES)[number];

/** Rate-service form: 1..5 whole stars (required) + optional comment (≤ SERVICE_REVIEW_COMMENT_MAX after trimming). */
export function makeServiceReviewSchema(messages: { rating: string; tooLong: string }) {
  return z.object({
    rating: z
      .number({ error: messages.rating })
      .int({ error: messages.rating })
      .min(1, { error: messages.rating })
      .max(5, { error: messages.rating }),
    comment: z.string().trim().max(SERVICE_REVIEW_COMMENT_MAX, { error: messages.tooLong }),
  });
}

export type ServiceReviewFormValues = z.infer<ReturnType<typeof makeServiceReviewSchema>>;

export const SERVICE_REVIEW_DEFAULTS: ServiceReviewFormValues = { rating: 0, comment: '' };

/** Form values → API input (blank comments are omitted). */
export function toServiceReviewInput(values: ServiceReviewFormValues): ServiceReviewInput {
  const comment = values.comment.trim();
  return comment ? { rating: values.rating, comment } : { rating: values.rating };
}

/** Completed jobs older than this no longer trigger the Home "Rate it" card. */
export const RATE_PROMPT_WINDOW_MS = 30 * 24 * 60 * 60_000;

/**
 * The booking the Home card should ask the driver to rate: the most recently completed,
 * unreviewed booking inside the prompt window that the driver hasn't dismissed.
 */
export function pickBookingToRate(
  bookings: readonly ServiceBooking[],
  nowMs: number,
  dismissed: ReadonlySet<string> = new Set(),
): ServiceBooking | undefined {
  let best: ServiceBooking | undefined;
  let bestAt = -Infinity;
  for (const b of bookings) {
    if (b.status !== 'COMPLETED' || b.review || dismissed.has(b.id)) continue;
    const at = Date.parse(b.completedAt ?? b.updatedAt);
    if (!Number.isFinite(at) || nowMs - at > RATE_PROMPT_WINDOW_MS) continue;
    if (at > bestAt) {
      best = b;
      bestAt = at;
    }
  }
  return best;
}

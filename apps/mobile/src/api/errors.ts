import { PLAN_CHANGE_COOLDOWN_DAYS, type ApiErrorBody, type ApiErrorCode, type ISODateString, type PlanChangeBlock } from '@echargex/shared';

/** Standard problem-details members; anything else in an error body is an extension member. */
const STANDARD_MEMBERS = new Set(['type', 'title', 'status', 'detail', 'code', 'traceId', 'errors']);

export class ApiError extends Error {
  readonly code: ApiErrorCode | 'NETWORK' | 'TIMEOUT';
  readonly status: number;
  readonly fieldErrors: { field: string; message: string }[];
  readonly traceId?: string;
  /**
   * Problem-details extension members (RFC 7807), e.g. `{ reason: 'COOLDOWN', availableAt }` on a
   * blocked plan change. Empty when the server sent none. See `getPlanChangeBlock`.
   */
  readonly details: Readonly<Record<string, unknown>>;

  constructor(
    code: ApiError['code'],
    message: string,
    opts: {
      status?: number;
      fieldErrors?: { field: string; message: string }[];
      traceId?: string;
      details?: Record<string, unknown>;
    } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts.status ?? 0;
    this.fieldErrors = opts.fieldErrors ?? [];
    this.traceId = opts.traceId;
    this.details = opts.details ?? {};
  }

  /** From a problem-details body; non-standard members become `details`. */
  static fromBody(body: ApiErrorBody & Record<string, unknown>): ApiError {
    const details: Record<string, unknown> = {};
    // Some servers nest extensions under `extensions`; top-level members win.
    const nested = body.extensions;
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) Object.assign(details, nested);
    for (const [key, value] of Object.entries(body)) if (!STANDARD_MEMBERS.has(key) && key !== 'extensions') details[key] = value;
    return new ApiError(body.code, body.detail || body.title, {
      status: body.status,
      fieldErrors: body.errors,
      traceId: body.traceId,
      details,
    });
  }

  get isAuthError(): boolean {
    return this.code === 'UNAUTHENTICATED';
  }

  get isNetworkError(): boolean {
    return this.code === 'NETWORK' || this.code === 'TIMEOUT';
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

const PLAN_CHANGE_BLOCKS: readonly PlanChangeBlock[] = ['NEGOTIATED_RATE', 'COOLDOWN', 'SAME_PLAN'];

/**
 * Why a self-serve plan change was refused (409 CONFLICT from PUT /vendor/commission-plan), with
 * the date the next switch is possible for COOLDOWN. null for any other error.
 */
export function getPlanChangeBlock(e: unknown): { reason: PlanChangeBlock; availableAt?: ISODateString; cooldownDays: number } | null {
  if (!isApiError(e) || e.code !== 'CONFLICT') return null;
  const { reason, availableAt } = e.details;
  if (typeof reason !== 'string' || !(PLAN_CHANGE_BLOCKS as readonly string[]).includes(reason)) return null;
  const block: { reason: PlanChangeBlock; availableAt?: ISODateString; cooldownDays: number } = {
    reason: reason as PlanChangeBlock,
    cooldownDays: PLAN_CHANGE_COOLDOWN_DAYS,
  };
  if (typeof availableAt === 'string' && Number.isFinite(Date.parse(availableAt))) block.availableAt = availableAt;
  return block;
}

/** Human-friendly message for any thrown value. Keep messages short & actionable. */
export function getErrorMessage(e: unknown): string {
  if (isApiError(e)) {
    switch (e.code) {
      case 'NETWORK':
        return 'You appear to be offline. Check your connection and try again.';
      case 'TIMEOUT':
        return 'The server took too long to respond. Please try again.';
      case 'UNAUTHENTICATED':
        return e.message || 'Please sign in to continue.';
      case 'FORBIDDEN':
        return e.message || "You don't have permission to do that.";
      case 'RATE_LIMITED':
        return 'Too many attempts. Please wait a moment and try again.';
      case 'INTERNAL':
        return 'Something went wrong on our side. Please try again.';
      default:
        return e.message || 'Something went wrong.';
    }
  }
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}

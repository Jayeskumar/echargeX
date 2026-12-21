import type { ApiErrorBody, ApiErrorCode } from '@echargex/shared';

export class ApiError extends Error {
  readonly code: ApiErrorCode | 'NETWORK' | 'TIMEOUT';
  readonly status: number;
  readonly fieldErrors: { field: string; message: string }[];
  readonly traceId?: string;

  constructor(
    code: ApiError['code'],
    message: string,
    opts: { status?: number; fieldErrors?: { field: string; message: string }[]; traceId?: string } = {},
  ) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = opts.status ?? 0;
    this.fieldErrors = opts.fieldErrors ?? [];
    this.traceId = opts.traceId;
  }

  static fromBody(body: ApiErrorBody): ApiError {
    return new ApiError(body.code, body.detail || body.title, {
      status: body.status,
      fieldErrors: body.errors,
      traceId: body.traceId,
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

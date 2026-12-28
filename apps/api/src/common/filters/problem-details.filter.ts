import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { type ApiErrorBody, type ApiErrorCode } from '@echargex/shared';
import { ThrottlerException } from '@nestjs/throttler';
import { type Request, type Response } from 'express';
import { AppException, ERROR_TITLES, type FieldError, type ProblemExtensions } from '../errors/app.exception';

const STATUS_TO_CODE: Record<number, ApiErrorCode> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHENTICATED',
  402: 'INSUFFICIENT_FUNDS',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  405: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'VALIDATION_FAILED',
  415: 'VALIDATION_FAILED',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/** Postgres SQLSTATE → API error mapping for constraint violations that escape the service layer. */
const PG_ERRORS: Record<string, { status: HttpStatus; code: ApiErrorCode; detail: string }> = {
  '23505': {
    status: HttpStatus.CONFLICT,
    code: 'CONFLICT',
    detail: 'A resource with the same unique value already exists',
  },
  '23503': {
    status: HttpStatus.CONFLICT,
    code: 'CONFLICT',
    detail: 'A referenced resource does not exist or is still in use',
  },
  '23514': { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_FAILED', detail: 'A value violates a data constraint' },
  '22P02': { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_FAILED', detail: 'Malformed identifier or value' },
  '22003': { status: HttpStatus.BAD_REQUEST, code: 'VALIDATION_FAILED', detail: 'Numeric value out of range' },
};

export const toKebab = (code: string): string => code.toLowerCase().replace(/_/g, '-');

/** Walks an error's `cause` chain (drizzle wraps driver errors) looking for a SQLSTATE code. */
export function findPgCode(err: unknown): string | undefined {
  let cur: unknown = err;
  for (let depth = 0; depth < 5 && cur && typeof cur === 'object'; depth++) {
    const code = (cur as { code?: unknown }).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
    cur = (cur as { cause?: unknown }).cause;
  }
  return undefined;
}

export function buildProblem(
  exception: unknown,
  problemTypeBase: string,
  traceId?: string,
): { body: ApiErrorBody; internal: boolean } {
  let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
  let code: ApiErrorCode = 'INTERNAL';
  let detail: string | undefined;
  let errors: FieldError[] | undefined;
  let extensions: ProblemExtensions | undefined;

  if (exception instanceof AppException) {
    status = exception.getStatus();
    code = exception.code;
    detail = exception.detail;
    errors = exception.fieldErrors;
    extensions = exception.extensions;
  } else if (exception instanceof ThrottlerException) {
    status = HttpStatus.TOO_MANY_REQUESTS;
    code = 'RATE_LIMITED';
    detail = 'Rate limit exceeded. Retry after the period indicated by the Retry-After header.';
  } else if (exception instanceof HttpException) {
    status = exception.getStatus();
    code = STATUS_TO_CODE[status] ?? (status >= 500 ? 'INTERNAL' : 'VALIDATION_FAILED');
    const res = exception.getResponse();
    if (typeof res === 'string') detail = res;
    else if (res && typeof res === 'object') {
      const msg = (res as { message?: unknown }).message;
      detail = Array.isArray(msg) ? msg.join('; ') : typeof msg === 'string' ? msg : undefined;
    }
    if (status === 404 && detail?.startsWith('Cannot ')) detail = 'The requested route does not exist';
  } else {
    const pgCode = findPgCode(exception);
    const mapped = pgCode ? PG_ERRORS[pgCode] : undefined;
    if (mapped) {
      status = mapped.status;
      code = mapped.code;
      detail = mapped.detail;
    } else {
      // body-parser / express errors carry `status` + `type`
      const e = exception as { status?: unknown; type?: unknown; expose?: unknown; message?: unknown };
      if (typeof e?.status === 'number' && e.status >= 400 && e.status < 500) {
        status = e.status;
        code = STATUS_TO_CODE[status] ?? 'VALIDATION_FAILED';
        detail =
          e.type === 'entity.too.large'
            ? 'Request body is too large'
            : e.type === 'entity.parse.failed'
              ? 'Request body is not valid JSON'
              : typeof e.message === 'string' && e.expose === true
                ? e.message
                : undefined;
      }
    }
  }

  const internal = status >= 500;
  if (internal) {
    status = status === 503 ? status : 500;
    code = 'INTERNAL';
    // Never leak internals (stack traces, SQL) to clients.
    detail = status === 503 ? 'Service temporarily unavailable' : 'An unexpected error occurred';
  }

  const body: ApiErrorBody = {
    ...(internal ? {} : extensions),
    type: `${problemTypeBase}${toKebab(code)}`,
    title: ERROR_TITLES[code],
    status,
    code,
    ...(detail ? { detail } : {}),
    ...(traceId ? { traceId } : {}),
    ...(errors?.length ? { errors } : {}),
  };
  return { body, internal };
}

/**
 * Global exception filter: renders every error as the `ApiErrorBody` envelope (RFC 7807 inspired)
 * defined in `@echargex/shared`.
 */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  constructor(private readonly problemTypeBase: string) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    const rawId = (req as unknown as { id?: unknown } | undefined)?.id;
    const traceId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId) : undefined;
    const { body, internal } = buildProblem(exception, this.problemTypeBase, traceId);

    if (internal) {
      this.logger.error(
        { err: exception, traceId, method: req?.method, url: req?.originalUrl },
        exception instanceof Error ? exception.message : 'Unhandled exception',
      );
    }
    if (res.headersSent) return;
    res.status(body.status).type('application/json').json(body);
  }
}

import { HttpException, HttpStatus } from '@nestjs/common';
import { type ApiErrorCode } from '@echargex/shared';

export interface FieldError {
  field: string;
  message: string;
}

/**
 * Extra RFC 7807 members rendered next to the standard ones (e.g. `reason`, `availableAt` on a blocked
 * plan change). Standard members (`type`, `title`, `status`, `code`, `detail`, `traceId`, `errors`) win.
 */
export type ProblemExtensions = Readonly<Record<string, string | number | boolean>>;

export const ERROR_TITLES: Record<ApiErrorCode, string> = {
  VALIDATION_FAILED: 'Validation failed',
  UNAUTHENTICATED: 'Authentication required',
  FORBIDDEN: 'Forbidden',
  NOT_FOUND: 'Resource not found',
  CONFLICT: 'Conflict',
  RATE_LIMITED: 'Too many requests',
  VENDOR_NOT_APPROVED: 'Vendor not approved',
  INSUFFICIENT_FUNDS: 'Insufficient wallet balance',
  CONNECTOR_UNAVAILABLE: 'Connector unavailable',
  INTERNAL: 'Internal server error',
};

/**
 * Domain-aware HTTP exception. Rendered by {@link ProblemDetailsFilter} as an `ApiErrorBody`.
 * Services throw these (via the {@link Errors} factory) instead of framework exceptions so the
 * machine-readable `code` is always explicit.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    status: HttpStatus,
    readonly detail?: string,
    readonly fieldErrors?: FieldError[],
    readonly extensions?: ProblemExtensions,
  ) {
    super(detail ?? ERROR_TITLES[code], status);
  }
}

export const Errors = {
  validation: (detail: string, fieldErrors?: FieldError[]) =>
    new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, detail, fieldErrors),
  unauthenticated: (detail = 'Missing or invalid credentials') =>
    new AppException('UNAUTHENTICATED', HttpStatus.UNAUTHORIZED, detail),
  forbidden: (detail = 'You do not have permission to perform this action') =>
    new AppException('FORBIDDEN', HttpStatus.FORBIDDEN, detail),
  notFound: (entity: string, id?: string) =>
    new AppException(
      'NOT_FOUND',
      HttpStatus.NOT_FOUND,
      id ? `${entity} '${id}' was not found` : `${entity} was not found`,
    ),
  conflict: (detail: string, extensions?: ProblemExtensions) =>
    new AppException('CONFLICT', HttpStatus.CONFLICT, detail, undefined, extensions),
  vendorNotApproved: (status: string) =>
    new AppException(
      'VENDOR_NOT_APPROVED',
      HttpStatus.FORBIDDEN,
      `Your vendor account is ${status}. This action is available once the platform has approved your business.`,
    ),
  insufficientFunds: (requiredMinor: number, balanceMinor: number) =>
    new AppException(
      'INSUFFICIENT_FUNDS',
      HttpStatus.PAYMENT_REQUIRED,
      `Wallet balance ${balanceMinor} is below the required ${requiredMinor} (minor units). Top up to continue.`,
    ),
  connectorUnavailable: (detail = 'The connector is not available') =>
    new AppException('CONNECTOR_UNAVAILABLE', HttpStatus.CONFLICT, detail),
  internal: (detail = 'An unexpected error occurred') =>
    new AppException('INTERNAL', HttpStatus.INTERNAL_SERVER_ERROR, detail),
};

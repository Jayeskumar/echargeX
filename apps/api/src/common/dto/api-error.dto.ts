import { type ApiErrorBody, type ApiErrorCode } from '@echargex/shared';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const CODES: ApiErrorCode[] = [
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'CONFLICT',
  'RATE_LIMITED',
  'VENDOR_NOT_APPROVED',
  'INSUFFICIENT_FUNDS',
  'CONNECTOR_UNAVAILABLE',
  'INTERNAL',
];

export class FieldErrorDto {
  @ApiProperty({ example: 'location.lat' })
  field!: string;

  @ApiProperty({ example: 'lat must not be greater than 90' })
  message!: string;
}

/**
 * RFC 7807-inspired error envelope returned for every non-2xx response. Some errors add extension members
 * (e.g. `reason` / `availableAt` on a blocked commission plan change — see `PlanChangeConflictDto`).
 */
export class ApiErrorBodyDto implements ApiErrorBody {
  @ApiProperty({ example: 'https://api.echargex.app/problems/validation-failed' })
  type!: string;

  @ApiProperty({ example: 'Validation failed' })
  title!: string;

  @ApiProperty({ example: 400 })
  status!: number;

  @ApiPropertyOptional({ example: 'Request validation failed' })
  detail?: string;

  @ApiProperty({ enum: CODES, enumName: 'ApiErrorCode', example: 'VALIDATION_FAILED' })
  code!: ApiErrorCode;

  @ApiPropertyOptional({ description: 'Correlates with the X-Request-Id response header and server logs' })
  traceId?: string;

  @ApiPropertyOptional({ type: [FieldErrorDto] })
  errors?: FieldErrorDto[];
}

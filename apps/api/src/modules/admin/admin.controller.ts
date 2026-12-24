import { type Paginated, type Vendor } from '@echargex/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { type AuthUser } from '../../common/auth/principal';
import { CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { ApiErrorBodyDto } from '../../common/dto/api-error.dto';
import { type AuditLogEntry } from '../audit/audit.service';
import { VendorDto } from '../vendors/dto/vendor.dto';
import { AdminService } from './admin.service';
import {
  AdminStatsDto,
  AdminVendorsQueryDto,
  AuditLogQueryDto,
  PaginatedAuditLogEntryDto,
  UpdateVendorStatusDto,
} from './dto/admin.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ type: ApiErrorBodyDto })
@ApiForbiddenResponse({ type: ApiErrorBodyDto })
@Roles('PLATFORM_ADMIN')
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('vendors')
  @ApiOperation({ summary: 'All vendors, optionally filtered by status (verification queue: status=PENDING)' })
  @ApiOkResponse({ type: [VendorDto] })
  vendors(@Query() q: AdminVendorsQueryDto): Promise<Vendor[]> {
    return this.admin.listVendors(q.status);
  }

  @Patch('vendors/:id/status')
  @ApiOperation({
    summary: 'Approve / reject / suspend / reinstate a vendor (audited)',
    description:
      'SUSPENDED hides every station of the vendor from drivers and disables its API keys. APPROVED clears statusReason.',
  })
  @ApiOkResponse({ type: VendorDto })
  @ApiNotFoundResponse({ type: ApiErrorBodyDto })
  setStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVendorStatusDto,
  ): Promise<Vendor> {
    return this.admin.setVendorStatus(user, id, body.status, body.reason);
  }

  @Get('stats')
  @ApiOperation({ summary: 'Platform KPIs' })
  @ApiOkResponse({ type: AdminStatsDto })
  stats(): Promise<AdminStatsDto> {
    return this.admin.stats();
  }

  @Get('audit-log')
  @ApiOperation({ summary: 'Audit trail of sensitive actions (newest first)' })
  @ApiOkResponse({ type: PaginatedAuditLogEntryDto })
  auditLog(@Query() q: AuditLogQueryDto): Promise<Paginated<AuditLogEntry>> {
    return this.admin.auditLog(q.page ?? 1, q.pageSize ?? 50, q.entityType, q.entityId);
  }
}

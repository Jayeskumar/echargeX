import { type VendorStatus } from '@echargex/shared';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request } from 'express';
import { VENDOR_ACCESS_KEY, type VendorAccessLevel } from '../../common/decorators/auth.decorators';
import { Errors } from '../../common/errors/app.exception';
import { VendorsRepository } from '../vendors/vendors.repository';

export const VENDOR_ACCESS_MATRIX: Record<VendorAccessLevel, readonly VendorStatus[]> = {
  read: ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'],
  profile: ['PENDING', 'APPROVED', 'REJECTED'],
  draft: ['PENDING', 'APPROVED'],
  approved: ['APPROVED'],
};

/**
 * Loads the caller's vendor (VENDOR_ADMIN only — enforced by RolesGuard) and applies the
 * vendor-lifecycle permission matrix. Status is read from the DB on every request so approval /
 * suspension takes effect immediately, without waiting for access tokens to expire.
 */
@Injectable()
export class VendorAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly vendors: VendorsRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const vendorId = req.user?.vendorId;
    if (!vendorId) throw Errors.forbidden('This account is not linked to a vendor');
    const vendor = await this.vendors.findById(vendorId);
    if (!vendor) throw Errors.forbidden('This account is not linked to a vendor');
    const level =
      this.reflector.getAllAndOverride<VendorAccessLevel | undefined>(VENDOR_ACCESS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ?? 'approved';
    if (!VENDOR_ACCESS_MATRIX[level].includes(vendor.status)) throw Errors.vendorNotApproved(vendor.status);
    req.vendorStatus = vendor.status;
    req.vendorContext = { id: vendor.id, status: vendor.status, ocpiPartyId: vendor.ocpiPartyId };
    return true;
  }
}

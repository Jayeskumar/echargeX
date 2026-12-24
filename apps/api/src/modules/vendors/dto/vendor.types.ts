import { type PostalAddress } from '@echargex/shared';
export { VENDOR_STATUSES, type Vendor, type VendorStatus } from '@echargex/shared';

/** Fields a vendor admin may edit on their own organisation. */
export interface UpdateVendorRequestShape {
  name?: string;
  legalName?: string;
  taxId?: string;
  website?: string;
  supportEmail?: string;
  supportPhone?: string;
  brandColor?: string;
  logoUrl?: string;
  address?: PostalAddress;
}

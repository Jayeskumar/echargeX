import type { VendorStatus } from '@echargex/shared';

import { useMyVendor } from '@/api/hooks/vendor';

export interface VendorAccess {
  status: VendorStatus | undefined;
  /** APPROVED: full access (publish, live status, API keys). */
  isApproved: boolean;
  /** PENDING vendors may create & edit unpublished drafts. */
  isPending: boolean;
  /** REJECTED / SUSPENDED vendors are read-only. */
  canEdit: boolean;
  canPublish: boolean;
}

/** Derives what the signed-in vendor may do from its verification status (mirrors the API rules). */
export function vendorAccess(status: VendorStatus | undefined): VendorAccess {
  const isApproved = status === 'APPROVED';
  const isPending = status === 'PENDING';
  return { status, isApproved, isPending, canEdit: isApproved || isPending, canPublish: isApproved };
}

export function useVendorAccess(): VendorAccess {
  const vendor = useMyVendor();
  return vendorAccess(vendor.data?.status);
}

import { VENDOR_STATUS_META, type VendorStatus } from '@echargex/shared';
import React from 'react';

import { Badge } from '@/components/ui';

export function VendorStatusBadge({ status, size = 'md' }: { status: VendorStatus; size?: 'sm' | 'md' }) {
  const meta = VENDOR_STATUS_META[status];
  return <Badge label={meta.label} tone={meta.tone} icon={meta.icon} size={size} />;
}

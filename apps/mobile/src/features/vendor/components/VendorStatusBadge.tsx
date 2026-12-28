import { VENDOR_STATUS_META, type VendorStatus } from '@echargex/shared';
import React from 'react';

import { Badge } from '@/components/ui';
import { useEnumLabels } from '@/i18n/enums';

export function VendorStatusBadge({ status, size = 'md' }: { status: VendorStatus; size?: 'sm' | 'md' }) {
  const meta = VENDOR_STATUS_META[status];
  const enums = useEnumLabels();
  return <Badge label={enums.vendorStatus(status)} tone={meta.tone} icon={meta.icon} size={size} />;
}

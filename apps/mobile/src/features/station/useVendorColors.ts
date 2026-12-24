import type { UUID, Vendor } from '@echargex/shared';
import { useMemo } from 'react';

import { useVendors } from '@/api/hooks';

const EMPTY: ReadonlyMap<UUID, Vendor> = new Map();

/** Vendor lookup (brand colour, verification) keyed by id. One query shared by every row on screen. */
export function useVendorMap(): ReadonlyMap<UUID, Vendor> {
  const { data } = useVendors();
  return useMemo(() => (data ? new Map(data.map((v) => [v.id, v])) : EMPTY), [data]);
}

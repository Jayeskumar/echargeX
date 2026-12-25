import { categoriesOf, type UUID, type Vendor } from '@echargex/shared';
import { useMemo } from 'react';

import { useVendors } from '@/api/hooks';

const EMPTY: ReadonlyMap<UUID, Vendor> = new Map();

/** Charging operators only — partner brands without stations (swap, service, rental…) are excluded. */
export function chargingOperators(vendors: readonly Vendor[]): Vendor[] {
  return vendors.filter((v) => categoriesOf(v).includes('CHARGING_NETWORK'));
}

/** Charging-operator lookup (brand colour, verification) keyed by id. One query shared by every row on screen. */
export function useVendorMap(): ReadonlyMap<UUID, Vendor> {
  const { data } = useVendors();
  return useMemo(() => (data ? new Map(chargingOperators(data).map((v) => [v.id, v])) : EMPTY), [data]);
}

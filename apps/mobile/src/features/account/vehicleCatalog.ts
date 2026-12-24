import type { ConnectorType } from '@echargex/shared';

/**
 * Popular EVs sold in India, used for quick-pick in the vehicle form.
 * Battery sizes are the most common variant (gross/usable as marketed); connector defaults follow the
 * Indian market: 4W EVs ship with CCS2 (DC) + Type 2 (AC); 2W EVs charge on Type 2 / Bharat AC-001.
 * Everything stays editable — this is a convenience, not a source of truth.
 */
export type VehicleKind = 'car' | 'two_wheeler';

export interface CatalogVehicle {
  id: string;
  make: string;
  model: string;
  batteryKwh: number;
  connectorTypes: ConnectorType[];
  kind: VehicleKind;
}

const CAR: ConnectorType[] = ['CCS2', 'TYPE2'];

export const VEHICLE_CATALOG: readonly CatalogVehicle[] = [
  { id: 'tata-nexon-ev', make: 'Tata', model: 'Nexon EV', batteryKwh: 45, connectorTypes: CAR, kind: 'car' },
  { id: 'tata-punch-ev', make: 'Tata', model: 'Punch EV', batteryKwh: 35, connectorTypes: CAR, kind: 'car' },
  { id: 'tata-tiago-ev', make: 'Tata', model: 'Tiago EV', batteryKwh: 24, connectorTypes: CAR, kind: 'car' },
  { id: 'tata-curvv-ev', make: 'Tata', model: 'Curvv EV', batteryKwh: 55, connectorTypes: CAR, kind: 'car' },
  { id: 'mg-zs-ev', make: 'MG', model: 'ZS EV', batteryKwh: 50.3, connectorTypes: CAR, kind: 'car' },
  { id: 'mg-windsor-ev', make: 'MG', model: 'Windsor EV', batteryKwh: 38, connectorTypes: CAR, kind: 'car' },
  { id: 'mg-comet-ev', make: 'MG', model: 'Comet EV', batteryKwh: 17.3, connectorTypes: ['TYPE2'], kind: 'car' },
  { id: 'mahindra-xuv400', make: 'Mahindra', model: 'XUV400', batteryKwh: 39.4, connectorTypes: CAR, kind: 'car' },
  { id: 'mahindra-be6', make: 'Mahindra', model: 'BE 6', batteryKwh: 79, connectorTypes: CAR, kind: 'car' },
  { id: 'mahindra-xev9e', make: 'Mahindra', model: 'XEV 9e', batteryKwh: 79, connectorTypes: CAR, kind: 'car' },
  { id: 'hyundai-creta-electric', make: 'Hyundai', model: 'Creta Electric', batteryKwh: 51.4, connectorTypes: CAR, kind: 'car' },
  { id: 'hyundai-ioniq5', make: 'Hyundai', model: 'Ioniq 5', batteryKwh: 72.6, connectorTypes: CAR, kind: 'car' },
  { id: 'byd-atto3', make: 'BYD', model: 'Atto 3', batteryKwh: 60.5, connectorTypes: CAR, kind: 'car' },
  { id: 'byd-seal', make: 'BYD', model: 'Seal', batteryKwh: 82.6, connectorTypes: CAR, kind: 'car' },
  { id: 'kia-ev6', make: 'Kia', model: 'EV6', batteryKwh: 84, connectorTypes: CAR, kind: 'car' },
  { id: 'citroen-ec3', make: 'Citroën', model: 'ëC3', batteryKwh: 29.2, connectorTypes: CAR, kind: 'car' },
  { id: 'ola-s1-pro', make: 'Ola', model: 'S1 Pro', batteryKwh: 4, connectorTypes: ['TYPE2', 'BHARAT_AC001'], kind: 'two_wheeler' },
  { id: 'ather-450x', make: 'Ather', model: '450X', batteryKwh: 3.7, connectorTypes: ['BHARAT_AC001'], kind: 'two_wheeler' },
  { id: 'tvs-iqube', make: 'TVS', model: 'iQube', batteryKwh: 3.4, connectorTypes: ['BHARAT_AC001'], kind: 'two_wheeler' },
  { id: 'bajaj-chetak', make: 'Bajaj', model: 'Chetak', batteryKwh: 3.2, connectorTypes: ['BHARAT_AC001'], kind: 'two_wheeler' },
];

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Catalogue entries whose "make model" contains the query (accent/space/case-insensitive). */
export function searchCatalog(query: string, limit = 5): CatalogVehicle[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  return VEHICLE_CATALOG.filter((v) => normalize(`${v.make}${v.model}`).includes(q) || normalize(v.model).includes(q)).slice(0, limit);
}

/** Exact (normalised) make + model match, used to highlight the selected quick-pick chip. */
export function findCatalogMatch(make: string, model: string): CatalogVehicle | undefined {
  const m = normalize(make);
  const mo = normalize(model);
  return VEHICLE_CATALOG.find((v) => normalize(v.make) === m && normalize(v.model) === mo);
}

export function vehicleKindIcon(kind: VehicleKind | undefined): string {
  return kind === 'two_wheeler' ? 'moped-electric' : 'car-electric';
}

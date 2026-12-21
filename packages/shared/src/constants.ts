import type {
  AccessType,
  Amenity,
  ConnectorStatus,
  ConnectorType,
  GeoPoint,
  IssueCategory,
  PowerType,
  StationAvailability,
  VendorStatus,
} from './domain';

/**
 * Display metadata for enums. `icon` values are MaterialCommunityIcons glyph names
 * (available in @expo/vector-icons) so the mobile app can render them directly.
 */
export interface EnumMeta {
  label: string;
  short?: string;
  icon: string;
  description?: string;
}

export const CONNECTOR_META: Record<ConnectorType, EnumMeta & { powerTypes: PowerType[] }> = {
  CCS2: { label: 'CCS2 (Combo 2)', short: 'CCS2', icon: 'ev-plug-ccs2', powerTypes: ['DC'], description: 'Most common DC fast-charging standard in India & Europe' },
  CCS1: { label: 'CCS1 (Combo 1)', short: 'CCS1', icon: 'ev-plug-ccs1', powerTypes: ['DC'], description: 'DC fast charging, North America' },
  CHADEMO: { label: 'CHAdeMO', short: 'CHAdeMO', icon: 'ev-plug-chademo', powerTypes: ['DC'], description: 'Japanese DC fast-charging standard' },
  TYPE2: { label: 'Type 2 (Mennekes)', short: 'Type 2', icon: 'ev-plug-type2', powerTypes: ['AC_1_PHASE', 'AC_3_PHASE'], description: 'Standard AC connector in India & Europe' },
  TYPE1: { label: 'Type 1 (J1772)', short: 'Type 1', icon: 'ev-plug-type1', powerTypes: ['AC_1_PHASE'], description: 'AC connector, North America & Japan' },
  GBT_DC: { label: 'GB/T DC', short: 'GB/T', icon: 'ev-plug-type2', powerTypes: ['DC'], description: 'Chinese DC standard' },
  NACS: { label: 'NACS (Tesla)', short: 'NACS', icon: 'ev-plug-tesla', powerTypes: ['AC_1_PHASE', 'DC'], description: 'North American Charging Standard' },
  BHARAT_AC001: { label: 'Bharat AC-001', short: 'AC-001', icon: 'power-plug', powerTypes: ['AC_1_PHASE'], description: 'Indian low-power AC standard (3.3 kW)' },
  BHARAT_DC001: { label: 'Bharat DC-001', short: 'DC-001', icon: 'power-plug-outline', powerTypes: ['DC'], description: 'Indian low-voltage DC standard (15 kW)' },
};

export const POWER_TYPE_META: Record<PowerType, EnumMeta> = {
  AC_1_PHASE: { label: 'AC (single phase)', short: 'AC', icon: 'sine-wave' },
  AC_3_PHASE: { label: 'AC (three phase)', short: 'AC 3φ', icon: 'sine-wave' },
  DC: { label: 'DC fast', short: 'DC', icon: 'lightning-bolt' },
};

/** Semantic colour tokens are resolved by the app theme (status.available, status.busy …). */
export const CONNECTOR_STATUS_META: Record<ConnectorStatus, EnumMeta & { tone: 'success' | 'warning' | 'info' | 'danger' | 'neutral' }> = {
  AVAILABLE: { label: 'Available', icon: 'check-circle', tone: 'success' },
  OCCUPIED: { label: 'In use', icon: 'timer-sand', tone: 'warning' },
  RESERVED: { label: 'Reserved', icon: 'calendar-clock', tone: 'info' },
  OUT_OF_SERVICE: { label: 'Out of service', icon: 'close-octagon', tone: 'danger' },
  UNKNOWN: { label: 'Unknown', icon: 'help-circle', tone: 'neutral' },
};

export const STATION_AVAILABILITY_META: Record<StationAvailability, EnumMeta & { tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  AVAILABLE: { label: 'Available', icon: 'ev-station', tone: 'success' },
  BUSY: { label: 'Busy', icon: 'ev-station', tone: 'warning' },
  OFFLINE: { label: 'Offline', icon: 'ev-station', tone: 'danger' },
  UNKNOWN: { label: 'Unknown', icon: 'ev-station', tone: 'neutral' },
};

export const AMENITY_META: Record<Amenity, EnumMeta> = {
  RESTROOM: { label: 'Restroom', icon: 'human-male-female' },
  CAFE: { label: 'Café', icon: 'coffee' },
  RESTAURANT: { label: 'Restaurant', icon: 'silverware-fork-knife' },
  WIFI: { label: 'Wi-Fi', icon: 'wifi' },
  SHOPPING: { label: 'Shopping', icon: 'shopping' },
  LOUNGE: { label: 'Lounge', icon: 'sofa' },
  ATM: { label: 'ATM', icon: 'cash' },
  PHARMACY: { label: 'Pharmacy', icon: 'pill' },
  HOTEL: { label: 'Hotel', icon: 'bed' },
  PLAYGROUND: { label: 'Kids area', icon: 'slide' },
  CAR_WASH: { label: 'Car wash', icon: 'car-wash' },
  COVERED_PARKING: { label: 'Covered parking', icon: 'garage' },
  SECURITY_24X7: { label: '24×7 security', icon: 'shield-check' },
  WHEELCHAIR_ACCESS: { label: 'Wheelchair access', icon: 'wheelchair-accessibility' },
};

export const ACCESS_TYPE_META: Record<AccessType, EnumMeta> = {
  PUBLIC: { label: 'Public', icon: 'earth' },
  CUSTOMERS_ONLY: { label: 'Customers only', icon: 'store' },
  RESIDENTS_ONLY: { label: 'Residents only', icon: 'home-city' },
  FLEET_ONLY: { label: 'Fleet only', icon: 'truck' },
};

export const VENDOR_STATUS_META: Record<VendorStatus, EnumMeta & { tone: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  PENDING: { label: 'Pending verification', icon: 'clock-outline', tone: 'warning' },
  APPROVED: { label: 'Verified', icon: 'check-decagram', tone: 'success' },
  REJECTED: { label: 'Rejected', icon: 'close-circle', tone: 'danger' },
  SUSPENDED: { label: 'Suspended', icon: 'pause-circle', tone: 'neutral' },
};

export const ISSUE_CATEGORY_META: Record<IssueCategory, EnumMeta> = {
  CONNECTOR_BROKEN: { label: 'Connector broken / damaged', icon: 'power-plug-off' },
  STATION_OFFLINE: { label: 'Station not working', icon: 'lan-disconnect' },
  WRONG_LOCATION: { label: 'Wrong location on map', icon: 'map-marker-alert' },
  WRONG_PRICE: { label: 'Price is incorrect', icon: 'currency-inr' },
  ACCESS_BLOCKED: { label: 'Bay blocked / no access', icon: 'car-off' },
  PAYMENT_PROBLEM: { label: 'Payment problem', icon: 'credit-card-off' },
  OTHER: { label: 'Something else', icon: 'dots-horizontal-circle' },
};

/** Default map centre when location permission is denied (Bengaluru, India). */
export const DEFAULT_CENTER: GeoPoint = { lat: 12.9716, lng: 77.5946 };
export const DEFAULT_SEARCH_RADIUS_KM = 25;
export const MAX_SEARCH_RADIUS_KM = 200;
export const DEFAULT_PAGE_SIZE = 50;
export const MAX_PAGE_SIZE = 200;
export const DEFAULT_CURRENCY = 'INR';
export const TERMS_VERSION = '2026-12-01';

/** Power bands used by filters & badges. */
export const POWER_BANDS = [
  { id: 'any', label: 'Any power', minKw: 0 },
  { id: 'ac', label: '7 kW+', minKw: 7 },
  { id: 'fast', label: '25 kW+', minKw: 25 },
  { id: 'rapid', label: '50 kW+', minKw: 50 },
  { id: 'ultra', label: '120 kW+', minKw: 120 },
] as const;

export const isDcConnector = (t: ConnectorType): boolean => CONNECTOR_META[t].powerTypes.includes('DC');

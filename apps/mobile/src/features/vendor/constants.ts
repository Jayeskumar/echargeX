/**
 * Vendor-portal constants.
 *
 * BRAND_SWATCHES are *domain data* (a vendor's brand colour is persisted as a hex string on
 * `Vendor.brandColor` and used for map pins / badges), not UI theme colours. Every swatch has
 * ≥ 4.5:1 contrast against white so white glyphs/initials on top stay legible in both themes.
 */
export const BRAND_SWATCHES = [
  { hex: '#00A366', name: 'Emerald' },
  { hex: '#0F766E', name: 'Teal' },
  { hex: '#0E7490', name: 'Cyan' },
  { hex: '#1557D6', name: 'Blue' },
  { hex: '#4338CA', name: 'Indigo' },
  { hex: '#7C3AED', name: 'Violet' },
  { hex: '#BE185D', name: 'Magenta' },
  { hex: '#C62828', name: 'Red' },
  { hex: '#B45309', name: 'Amber' },
  { hex: '#334155', name: 'Slate' },
] as const;

export const DEFAULT_BRAND_COLOR = BRAND_SWATCHES[0].hex;

/** Foreground for glyphs drawn on top of a brand swatch (all swatches are dark enough for white). */
export const ON_BRAND_COLOR = '#FFFFFF';

export interface CountryOption {
  code: string;
  name: string;
  /** Label used for the tax registration number. */
  taxLabel: string;
  postalLabel: string;
  dialCode: string;
}

/** Countries offered during onboarding (v1 focuses on India; others use generic validation). */
export const COUNTRIES: CountryOption[] = [
  { code: 'IN', name: 'India', taxLabel: 'GSTIN', postalLabel: 'PIN code', dialCode: '+91' },
  { code: 'AE', name: 'United Arab Emirates', taxLabel: 'TRN', postalLabel: 'Postal code', dialCode: '+971' },
  { code: 'SG', name: 'Singapore', taxLabel: 'GST reg. no.', postalLabel: 'Postal code', dialCode: '+65' },
  { code: 'GB', name: 'United Kingdom', taxLabel: 'VAT number', postalLabel: 'Postcode', dialCode: '+44' },
  { code: 'DE', name: 'Germany', taxLabel: 'USt-IdNr. (VAT)', postalLabel: 'Postleitzahl', dialCode: '+49' },
  { code: 'US', name: 'United States', taxLabel: 'EIN', postalLabel: 'ZIP code', dialCode: '+1' },
];

export function countryOption(code: string): CountryOption {
  return (
    COUNTRIES.find((c) => c.code === code) ?? { code, name: code, taxLabel: 'Tax ID', postalLabel: 'Postal code', dialCode: '' }
  );
}

/** Station photo placeholders bundled with the app (resolved by `resolvePhoto`). */
export const SAMPLE_STATION_PHOTOS = Array.from({ length: 12 }, (_, i) => `bundle://station-${String(i + 1).padStart(2, '0')}`);

export const MAX_STATION_PHOTOS = 6;

/** Public developer docs for the real-time integration API. */
export const INTEGRATION_API_BASE = 'https://api.echargex.app/v1';

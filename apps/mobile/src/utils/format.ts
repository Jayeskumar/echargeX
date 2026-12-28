import { formatDistanceToNowStrict, type Locale } from 'date-fns';
import { enIN } from 'date-fns/locale/en-IN';
import { hi } from 'date-fns/locale/hi';
import i18next from 'i18next';

export type DistanceUnit = 'km' | 'mi';

const KM_PER_MI = 1.609344;

export function formatDistance(km: number, unit: DistanceUnit = 'km'): string {
  if (!Number.isFinite(km)) return '–';
  if (unit === 'mi') {
    const mi = km / KM_PER_MI;
    if (mi < 0.1) return `${Math.round(mi * 5280)} ft`;
    return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
  }
  if (km < 1) return `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

export function formatPower(kw: number): string {
  if (!Number.isFinite(kw) || kw <= 0) return '–';
  return `${kw % 1 === 0 ? kw : kw.toFixed(1)} kW`;
}

const currencyFormatters = new Map<string, Intl.NumberFormat>();

export function formatCurrency(amount: number, currency = 'INR', locale = 'en-IN'): string {
  const key = `${locale}|${currency}`;
  let f = currencyFormatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 2, minimumFractionDigits: 0 });
    } catch {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    }
    currencyFormatters.set(key, f);
  }
  return f.format(amount);
}

export function formatPricePerKwh(price: number | null | undefined, currency = 'INR'): string {
  if (price == null) return '–';
  if (price === 0) return 'Free';
  return `${formatCurrency(price, currency)}/kWh`;
}

/** date-fns locale for the current UI language ("5 मिनट पहले" in Hindi). */
function dateLocale(): Locale {
  return i18next.language?.startsWith('hi') ? hi : enIN;
}

const DEVANAGARI_DIGITS = /[\u0966-\u096F]/g;

/**
 * "5 minutes ago" / "5 मिनट पहले". Digits stay Latin in every language, like the app's other numbers
 * (the date-fns Hindi locale would otherwise write "५").
 */
export function formatRelativeTime(iso: string): string {
  try {
    const text = formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: dateLocale() });
    return text.replace(DEVANAGARI_DIGITS, (d) => String(d.charCodeAt(0) - 0x0966));
  } catch {
    return '';
  }
}

export function formatRating(avg: number): string {
  return avg > 0 ? avg.toFixed(1) : '–';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

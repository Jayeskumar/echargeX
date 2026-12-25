import React from 'react';

import { Text, type TextProps } from './Text';

/** ISO-4217 currencies without minor units (amount is already whole). */
const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX']);

const formatters = new Map<string, Intl.NumberFormat>();

export interface FormatMoneyOptions {
  locale?: string;
  /** Prefix positive amounts with "+" (credits). `'auto'` = only sign negatives (default). */
  sign?: 'auto' | 'always' | 'never';
  /** Drop ".00" on whole amounts (default true). */
  trimZeroFraction?: boolean;
  /** Compact notation for large values (₹12.5L / $1.2K). */
  compact?: boolean;
}

/** Formats an integer amount in MINOR units (paise/cents) as a localised currency string. */
export function formatMoney(amountMinor: number, currency = 'INR', options: FormatMoneyOptions = {}): string {
  const { locale = currency === 'INR' ? 'en-IN' : 'en-US', sign = 'auto', trimZeroFraction = true, compact = false } = options;
  const code = currency.toUpperCase();
  const digits = ZERO_DECIMAL.has(code) ? 0 : 2;
  const safeMinor = Number.isFinite(amountMinor) ? Math.round(amountMinor) : 0;
  const major = safeMinor / 10 ** digits;
  const whole = safeMinor % 10 ** digits === 0;
  const minFraction = compact || (trimZeroFraction && whole) ? 0 : digits;
  const key = `${locale}|${code}|${minFraction}|${compact ? 1 : 0}|${sign}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      f = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: minFraction,
        maximumFractionDigits: compact ? 1 : digits,
        notation: compact ? 'compact' : 'standard',
        signDisplay: sign === 'always' ? 'exceptZero' : sign === 'never' ? 'never' : 'auto',
      });
    } catch {
      f = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
    }
    formatters.set(key, f);
  }
  return f.format(major);
}

export interface MoneyTextProps extends Omit<TextProps, 'children'> {
  /** Integer amount in minor units (paise for INR, cents for USD). */
  amountMinor: number;
  currency?: string;
  locale?: string;
  sign?: FormatMoneyOptions['sign'];
  trimZeroFraction?: boolean;
  compact?: boolean;
  /** Colour credits green and debits red automatically (overrides `color`). */
  toneBySign?: boolean;
}

/** Tabular, localised money. `<MoneyText amountMinor={wallet.balanceMinor} currency="INR" variant="hero" />` */
export function MoneyText({
  amountMinor,
  currency = 'INR',
  locale,
  sign,
  trimZeroFraction,
  compact,
  toneBySign,
  variant = 'bodyStrong',
  color,
  accessibilityLabel,
  ...rest
}: MoneyTextProps) {
  const label = formatMoney(amountMinor, currency, { locale, sign, trimZeroFraction, compact });
  const full = compact ? formatMoney(amountMinor, currency, { locale, sign, trimZeroFraction }) : label;
  const tone = toneBySign ? (amountMinor > 0 ? 'success' : amountMinor < 0 ? 'danger' : 'text') : undefined;
  return (
    <Text {...rest} variant={variant} color={tone ?? color ?? 'text'} tabular accessibilityLabel={accessibilityLabel ?? full}>
      {label}
    </Text>
  );
}

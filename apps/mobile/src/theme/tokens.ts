import type { PartnerCategory } from '@echargex/shared';
import type { TextStyle, ViewStyle } from 'react-native';

/** Raw brand palette. Feature code must use semantic colours from `useTheme().colors` instead. */
export const palette = {
  navy950: '#050B16',
  navy900: '#0A1628',
  navy800: '#111F36',
  navy700: '#1A2B47',
  navy600: '#273A5C',
  green500: '#00C27A',
  green600: '#00A366',
  green400: '#2FD892',
  green100: '#D9F7EA',
  green900: '#073D29',
  blue500: '#1E6BFF',
  blue600: '#1557D6',
  blue100: '#E1EBFF',
  blue900: '#0B2559',
  amber500: '#F5A524',
  amber100: '#FDF0D9',
  amber900: '#4A3208',
  red500: '#E5484D',
  red100: '#FCE4E5',
  red900: '#4D1517',
  slate50: '#F7F9FC',
  slate100: '#EEF2F7',
  slate200: '#E2E8F0',
  slate300: '#CBD5E1',
  slate400: '#94A3B8',
  slate500: '#64748B',
  slate600: '#475569',
  slate700: '#334155',
  slate800: '#1E293B',
  white: '#FFFFFF',
  black: '#000000',
  // Super-app accents (partner categories, promo surfaces).
  violet500: '#7C5CFF',
  violet100: '#ECE8FF',
  violet900: '#2A1F66',
  teal500: '#14B8A6',
  teal100: '#D5F5F1',
  teal900: '#0B3F3A',
  pink500: '#E5489A',
  pink100: '#FCE4F1',
  pink900: '#4F1636',
  orange500: '#F97316',
  orange100: '#FFEAD9',
  orange900: '#4D2308',
  cyan500: '#06B6D4',
  cyan100: '#D6F6FB',
  cyan900: '#0A3A45',
  indigo500: '#4F5BD5',
  indigo100: '#E4E6FA',
  indigo900: '#1E2358',
} as const;

/** Accent set for one partner category (chips, tiles, map pins, headers). */
export interface CategoryColor {
  /** Solid accent (icons on soft bg, active borders, pins). */
  accent: string;
  /** Tinted background for tiles / chips. */
  soft: string;
  /** Foreground that passes contrast on `soft`. */
  onSoft: string;
}

/** A LinearGradient-ready colour tuple (`<LinearGradient colors={theme.gradients.wallet} />`). */
export type GradientStops = readonly [string, string, ...string[]];

export type GradientName = 'brand' | 'hero' | 'wallet' | 'rewards' | 'partner' | 'promo' | 'night' | 'success' | 'warning' | 'danger';

export type Tone = 'brand' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface ThemeColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  surfaceElevated: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  textInverse: string;
  primary: string;
  primaryPressed: string;
  onPrimary: string;
  primarySoft: string;
  secondary: string;
  onSecondary: string;
  secondarySoft: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  neutral: string;
  /** Tinted background per tone (badges, banners). */
  toneBg: Record<Tone, string>;
  /** Foreground per tone. */
  toneFg: Record<Tone, string>;
  /** Station availability colours (map pins, dots). */
  status: { available: string; busy: string; offline: string; unknown: string };
  overlay: string;
  skeleton: string;
  tabBar: string;
  tabBarBorder: string;
  inputBg: string;
  shadow: string;
  /** Accent colours per partner category (`colors.category.BATTERY_SWAP.accent`). */
  category: Record<PartnerCategory, CategoryColor>;
  /** Text / icons drawn on top of `gradients.*` surfaces (always light). */
  onGradient: string;
  /** Muted text on gradient surfaces. */
  onGradientMuted: string;
  /** Translucent white layer for chips/tiles placed on gradients. */
  glass: string;
  /** 1px highlight on the top edge of elevated dark surfaces (fakes light from above). */
  highlight: string;
  /** Scrim behind bottom sheets / modals (slightly stronger than `overlay`). */
  scrim: string;
  /** Track colour for progress rings / bars. */
  track: string;
}

const light: ThemeColors = {
  background: palette.slate50,
  surface: palette.white,
  surfaceAlt: palette.slate100,
  surfaceElevated: palette.white,
  border: palette.slate200,
  borderStrong: palette.slate300,
  text: palette.navy900,
  textMuted: palette.slate600,
  textSubtle: palette.slate400,
  textInverse: palette.white,
  primary: palette.green500,
  primaryPressed: palette.green600,
  onPrimary: palette.white,
  primarySoft: palette.green100,
  secondary: palette.blue500,
  onSecondary: palette.white,
  secondarySoft: palette.blue100,
  success: palette.green600,
  warning: '#C47F0E',
  danger: palette.red500,
  info: palette.blue500,
  neutral: palette.slate500,
  toneBg: {
    brand: palette.green100,
    success: palette.green100,
    warning: palette.amber100,
    danger: palette.red100,
    info: palette.blue100,
    neutral: palette.slate100,
  },
  toneFg: {
    brand: palette.green600,
    success: '#00804F',
    warning: '#8A5A06',
    danger: '#B4282D',
    info: palette.blue600,
    neutral: palette.slate600,
  },
  status: { available: palette.green500, busy: palette.amber500, offline: palette.red500, unknown: palette.slate400 },
  overlay: 'rgba(10,22,40,0.45)',
  skeleton: palette.slate200,
  tabBar: palette.white,
  tabBarBorder: palette.slate200,
  inputBg: palette.white,
  shadow: '#0A1628',
  category: {
    CHARGING_NETWORK: { accent: palette.green600, soft: palette.green100, onSoft: '#00804F' },
    BATTERY_SWAP: { accent: palette.blue500, soft: palette.blue100, onSoft: palette.blue600 },
    EV_SERVICE: { accent: palette.orange500, soft: palette.orange100, onSoft: '#B4500A' },
    HOME_CHARGER_INSTALL: { accent: palette.violet500, soft: palette.violet100, onSoft: '#5536E0' },
    ROADSIDE_ASSISTANCE: { accent: palette.red500, soft: palette.red100, onSoft: '#B4282D' },
    EV_RENTAL: { accent: palette.teal500, soft: palette.teal100, onSoft: '#0B7A6E' },
    INSURANCE: { accent: palette.indigo500, soft: palette.indigo100, onSoft: '#3540B0' },
    ACCESSORIES: { accent: palette.pink500, soft: palette.pink100, onSoft: '#B3246F' },
  },
  onGradient: palette.white,
  onGradientMuted: 'rgba(255,255,255,0.78)',
  glass: 'rgba(255,255,255,0.18)',
  highlight: 'rgba(255,255,255,0.9)',
  scrim: 'rgba(10,22,40,0.55)',
  track: palette.slate200,
};

const dark: ThemeColors = {
  background: palette.navy950,
  surface: palette.navy900,
  surfaceAlt: palette.navy800,
  surfaceElevated: palette.navy700,
  border: palette.navy700,
  borderStrong: palette.navy600,
  text: '#F1F5F9',
  textMuted: palette.slate400,
  textSubtle: palette.slate500,
  textInverse: palette.navy900,
  primary: palette.green500,
  primaryPressed: palette.green400,
  onPrimary: palette.navy950,
  primarySoft: palette.green900,
  secondary: '#4D8BFF',
  onSecondary: palette.white,
  secondarySoft: palette.blue900,
  success: palette.green400,
  warning: palette.amber500,
  danger: '#FF6B70',
  info: '#6FA0FF',
  neutral: palette.slate400,
  toneBg: {
    brand: palette.green900,
    success: palette.green900,
    warning: palette.amber900,
    danger: palette.red900,
    info: palette.blue900,
    neutral: palette.navy800,
  },
  toneFg: {
    brand: palette.green400,
    success: palette.green400,
    warning: '#FFC363',
    danger: '#FF8A8E',
    info: '#8DB4FF',
    neutral: palette.slate300,
  },
  status: { available: palette.green500, busy: palette.amber500, offline: '#FF5C61', unknown: palette.slate500 },
  overlay: 'rgba(0,0,0,0.6)',
  skeleton: palette.navy700,
  tabBar: palette.navy900,
  tabBarBorder: palette.navy700,
  inputBg: palette.navy800,
  shadow: '#000000',
  category: {
    CHARGING_NETWORK: { accent: palette.green400, soft: palette.green900, onSoft: palette.green400 },
    BATTERY_SWAP: { accent: '#6FA0FF', soft: palette.blue900, onSoft: '#8DB4FF' },
    EV_SERVICE: { accent: '#FF9A4D', soft: palette.orange900, onSoft: '#FFB37A' },
    HOME_CHARGER_INSTALL: { accent: '#9D85FF', soft: palette.violet900, onSoft: '#B7A6FF' },
    ROADSIDE_ASSISTANCE: { accent: '#FF6B70', soft: palette.red900, onSoft: '#FF8A8E' },
    EV_RENTAL: { accent: '#2DD4BF', soft: palette.teal900, onSoft: '#5EEAD4' },
    INSURANCE: { accent: '#8A93FF', soft: palette.indigo900, onSoft: '#A9B0FF' },
    ACCESSORIES: { accent: '#F472B6', soft: palette.pink900, onSoft: '#F9A8D4' },
  },
  onGradient: palette.white,
  onGradientMuted: 'rgba(255,255,255,0.74)',
  glass: 'rgba(255,255,255,0.12)',
  highlight: 'rgba(255,255,255,0.06)',
  scrim: 'rgba(0,0,0,0.66)',
  track: palette.navy700,
};

export const colorSchemes = { light, dark } as const;

/**
 * Brand gradients (diagonal, top-left → bottom-right by default). All of them keep white text
 * above 4.5:1 contrast across the whole surface, so `colors.onGradient` is always safe on them.
 */
const lightGradients: Record<GradientName, GradientStops> = {
  brand: ['#00C27A', '#00A3A0', '#1E6BFF'],
  hero: ['#0A1628', '#123B5E', '#007A5A'],
  wallet: ['#0B2559', '#1557D6', '#00A366'],
  rewards: ['#7C5CFF', '#C2417F', '#F5A524'],
  partner: ['#111F36', '#273A5C', '#00A366'],
  promo: ['#1557D6', '#7C5CFF'],
  night: ['#050B16', '#111F36'],
  success: ['#00A366', '#00804F'],
  warning: ['#D98A0B', '#A86605'],
  danger: ['#E5484D', '#B4282D'],
};

const darkGradients: Record<GradientName, GradientStops> = {
  brand: ['#00A366', '#00807E', '#1557D6'],
  hero: ['#0A1628', '#0F3350', '#00684C'],
  wallet: ['#0A1E47', '#1446B0', '#008556'],
  rewards: ['#5F45D6', '#A3356A', '#C98516'],
  partner: ['#0A1628', '#1A2B47', '#00855A'],
  promo: ['#1446B0', '#5F45D6'],
  night: ['#050B16', '#0A1628'],
  success: ['#008556', '#006A40'],
  warning: ['#B8740A', '#8A5704'],
  danger: ['#C8353A', '#8F1F23'],
};

export const gradientSchemes = { light: lightGradients, dark: darkGradients } as const;

export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;
export type SpacingToken = keyof typeof spacing;

export const radii = {
  none: 0,
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  xxl: 28,
  /** Hero / wallet cards and bottom sheets. */
  xxxl: 36,
  pill: 999,
} as const;
export type RadiusToken = keyof typeof radii;

export type TypographyVariant =
  | 'display'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'title'
  | 'body'
  | 'bodyStrong'
  | 'callout'
  | 'caption'
  | 'captionStrong'
  | 'label'
  | 'overline'
  | 'mono'
  /** 40pt hero numbers (wallet balance, live kWh). Pair with `tabular`. */
  | 'hero'
  /** 20pt semibold amount / stat value. Pair with `tabular`. */
  | 'amount';

export const typography: Record<TypographyVariant, TextStyle> = {
  display: { fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.5 },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.3 },
  h2: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  h3: { fontSize: 18, lineHeight: 24, fontWeight: '700' },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  callout: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  captionStrong: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  label: { fontSize: 13, lineHeight: 16, fontWeight: '600', letterSpacing: 0.1 },
  overline: { fontSize: 11, lineHeight: 14, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' },
  mono: { fontSize: 13, lineHeight: 18, fontWeight: '500', fontFamily: 'monospace' },
  hero: { fontSize: 40, lineHeight: 46, fontWeight: '800', letterSpacing: -1 },
  amount: { fontSize: 20, lineHeight: 26, fontWeight: '700', letterSpacing: -0.2 },
};

export type ElevationLevel = 0 | 1 | 2 | 3;

/**
 * Platform shadow for an elevation level. On dark backgrounds a faint navy shadow is invisible, so
 * pass `scheme: 'dark'` (the theme's `elevation()` does) to get deeper, wider black shadows.
 * Pair dark elevated surfaces with `colors.surfaceElevated` + a `colors.highlight` top border.
 */
export function elevation(level: ElevationLevel, shadowColor: string, scheme: 'light' | 'dark' = 'light'): ViewStyle {
  if (level === 0) return {};
  const map = (
    scheme === 'dark'
      ? {
          1: { opacity: 0.35, radius: 8, height: 3, elevation: 3 },
          2: { opacity: 0.45, radius: 16, height: 6, elevation: 6 },
          3: { opacity: 0.55, radius: 28, height: 12, elevation: 12 },
        }
      : {
          1: { opacity: 0.06, radius: 6, height: 2, elevation: 2 },
          2: { opacity: 0.1, radius: 12, height: 4, elevation: 5 },
          3: { opacity: 0.16, radius: 20, height: 8, elevation: 10 },
        }
  )[level];
  return {
    shadowColor,
    shadowOpacity: map.opacity,
    shadowRadius: map.radius,
    shadowOffset: { width: 0, height: map.height },
    elevation: map.elevation,
  };
}

export const motion = {
  fast: 120,
  normal: 220,
  slow: 360,
  /** Delay between staggered list/section entrances (`<FadeInUp index={i} />`). */
  stagger: 60,
  /** Target scale for press feedback (`usePressScale`). */
  pressScale: 0.97,
  /** Entrance travel distance in dp for `FadeInUp`. */
  enterOffset: 12,
} as const;

export const layout = {
  minTouchTarget: 44,
  maxContentWidth: 640,
  screenPadding: spacing.lg,
  /** Comfortable touch target for primary tiles (ActionTile icon well, sheet handles). */
  comfortableTouchTarget: 48,
  /** Gap between grid tiles (ActionTile, StatTile). */
  gridGap: spacing.md,
} as const;

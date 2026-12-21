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
} as const;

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
};

export const colorSchemes = { light, dark } as const;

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
  | 'mono';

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
};

export type ElevationLevel = 0 | 1 | 2 | 3;

export function elevation(level: ElevationLevel, shadowColor: string): ViewStyle {
  if (level === 0) return {};
  const map = {
    1: { opacity: 0.06, radius: 6, height: 2, elevation: 2 },
    2: { opacity: 0.1, radius: 12, height: 4, elevation: 5 },
    3: { opacity: 0.16, radius: 20, height: 8, elevation: 10 },
  }[level];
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
} as const;

export const layout = {
  minTouchTarget: 44,
  maxContentWidth: 640,
  screenPadding: spacing.lg,
} as const;

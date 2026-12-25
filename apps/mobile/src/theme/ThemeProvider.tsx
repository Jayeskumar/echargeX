import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

import { usePreferencesStore } from '@/stores/preferences';

import {
  colorSchemes,
  elevation,
  gradientSchemes,
  layout,
  motion,
  radii,
  spacing,
  typography,
  type ElevationLevel,
  type GradientName,
  type GradientStops,
  type ThemeColors,
} from './tokens';

export interface Theme {
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: ThemeColors;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  motion: typeof motion;
  layout: typeof layout;
  elevation: (level: ElevationLevel) => ReturnType<typeof elevation>;
  /** Brand gradients tuned per scheme — pass straight to `<LinearGradient colors={...} />`. */
  gradients: Record<GradientName, GradientStops>;
}

function buildTheme(scheme: 'light' | 'dark'): Theme {
  const colors = colorSchemes[scheme];
  return {
    scheme,
    isDark: scheme === 'dark',
    colors,
    spacing,
    radii,
    typography,
    motion,
    layout,
    elevation: (level) => elevation(level, colors.shadow, scheme),
    gradients: gradientSchemes[scheme],
  };
}

const lightTheme = buildTheme('light');
const darkTheme = buildTheme('dark');

const ThemeContext = createContext<Theme>(lightTheme);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const mode = usePreferencesStore((s) => s.themeMode);
  const scheme: 'light' | 'dark' = mode === 'system' ? (system === 'dark' ? 'dark' : 'light') : mode;
  const value = useMemo(() => (scheme === 'dark' ? darkTheme : lightTheme), [scheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Memoised style factory bound to the current theme.
 * Usage: const styles = useThemedStyles(makeStyles); const makeStyles = (t: Theme) => StyleSheet.create({...})
 */
export function useThemedStyles<T>(factory: (theme: Theme) => T): T {
  const theme = useTheme();
  return useMemo(() => factory(theme), [factory, theme]);
}

export { lightTheme, darkTheme };

import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Animated, Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';
import type { ElevationLevel, GradientName, GradientStops, RadiusToken, SpacingToken } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { usePressScale } from './usePressScale';

export interface GradientCardProps {
  children?: React.ReactNode;
  /** Theme gradient name or explicit colour stops (default `'brand'`). */
  gradient?: GradientName | GradientStops;
  /** Gradient direction; default diagonal top-left → bottom-right. */
  start?: { x: number; y: number };
  end?: { x: number; y: number };
  padding?: SpacingToken;
  radius?: RadiusToken;
  elevation?: ElevationLevel;
  /** Draw soft decorative orbs in the corner (premium wallet look). Default true. */
  decorated?: boolean;
  onPress?: PressableProps['onPress'];
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

/** Card with a brand gradient background. Content should use `color="onGradient"` text. */
export function GradientCard({
  children,
  gradient = 'brand',
  start = { x: 0, y: 0 },
  end = { x: 1, y: 1 },
  padding = 'xl',
  radius = 'xxl',
  elevation = 2,
  decorated = true,
  onPress,
  style,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: GradientCardProps) {
  const t = useTheme();
  const press = usePressScale(0.98);
  const colors = typeof gradient === 'string' ? t.gradients[gradient] : gradient;
  const shell: ViewStyle = { borderRadius: t.radii[radius], ...t.elevation(elevation) };
  const body = (
    <LinearGradient colors={colors} start={start} end={end} style={[styles.fill, { borderRadius: t.radii[radius], padding: t.spacing[padding] }]}>
      {decorated ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.orb, { width: 220, height: 220, top: -90, right: -70, backgroundColor: t.colors.glass }]} />
          <View style={[styles.orb, { width: 140, height: 140, bottom: -70, right: 40, backgroundColor: t.colors.glass, opacity: 0.6 }]} />
        </View>
      ) : null}
      {children}
    </LinearGradient>
  );
  if (!onPress) {
    return (
      <View style={[shell, style]} testID={testID} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      testID={testID}
      style={style}
    >
      <Animated.View style={[shell, press.animatedStyle]}>{body}</Animated.View>
    </Pressable>
  );
}

export interface HeroCardProps extends Omit<GradientCardProps, 'children'> {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  icon?: IconName | string;
  /** Big value line (e.g. a `<MoneyText variant="hero" color="onGradient" />`). */
  value?: React.ReactNode;
  /** Top-right slot (badge, avatar, IconButton). */
  right?: React.ReactNode;
  /** Bottom slot: action buttons / chips row. */
  footer?: React.ReactNode;
}

/** Opinionated gradient hero: eyebrow, title, optional big value and footer actions. */
export function HeroCard({ eyebrow, title, subtitle, icon, value, right, footer, gradient = 'hero', accessibilityLabel, ...rest }: HeroCardProps) {
  const t = useTheme();
  return (
    <GradientCard gradient={gradient} accessibilityLabel={accessibilityLabel ?? (rest.onPress ? [eyebrow, title, subtitle].filter(Boolean).join('. ') : undefined)} {...rest}>
      <View style={{ gap: t.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: t.spacing.md }}>
          {icon ? (
            <View
              style={{
                width: t.layout.comfortableTouchTarget,
                height: t.layout.comfortableTouchTarget,
                borderRadius: t.radii.lg,
                backgroundColor: t.colors.glass,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name={icon} size={26} color="onGradient" />
            </View>
          ) : null}
          <View style={{ flex: 1, gap: t.spacing.xxs }}>
            {eyebrow ? (
              <Text variant="overline" color="onGradientMuted">
                {eyebrow}
              </Text>
            ) : null}
            <Text variant="h3" color="onGradient" accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="callout" color="onGradientMuted">
                {subtitle}
              </Text>
            ) : null}
          </View>
          {right}
        </View>
        {value ? <View>{value}</View> : null}
        {footer ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>{footer}</View> : null}
      </View>
    </GradientCard>
  );
}

const styles = StyleSheet.create({
  fill: { overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: 999 },
});

import React, { useEffect, useId, useState } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';

import { useTheme } from '@/theme';
import type { GradientName } from '@/theme/tokens';

import { useReducedMotion } from './useReducedMotion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ProgressRingProps {
  /** 0…1 (clamped). */
  progress: number;
  /** Outer diameter in dp (default 168). */
  size?: number;
  strokeWidth?: number;
  /** Solid stroke colour (default `colors.primary`). Ignored when `gradient` is set. */
  color?: string;
  /** Stroke with a theme gradient, e.g. `'brand'`. */
  gradient?: GradientName;
  trackColor?: string;
  /** Animate changes (default true; disabled under reduce-motion). */
  animated?: boolean;
  duration?: number;
  /** Centre content (kWh, %, time left). */
  children?: React.ReactNode;
  /** Spoken label, e.g. "Battery 64 percent". Value is exposed via accessibilityValue. */
  accessibilityLabel: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Circular progress for live charging / goals (react-native-svg + RN Animated). */
export function ProgressRing({
  progress,
  size = 168,
  strokeWidth = 14,
  color,
  gradient,
  trackColor,
  animated = true,
  duration,
  children,
  accessibilityLabel,
  style,
  testID,
}: ProgressRingProps) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const gradId = `ring${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const clamped = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const [value] = useState(() => new Animated.Value(clamped));

  useEffect(() => {
    if (!animated || reduceMotion) {
      value.setValue(clamped);
      return;
    }
    const anim = Animated.timing(value, {
      toValue: clamped,
      duration: duration ?? t.motion.slow * 2,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [animated, clamped, duration, reduceMotion, t.motion.slow, value]);

  const dashOffset = value.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] });
  const stops = gradient ? t.gradients[gradient] : null;
  const stroke = stops ? `url(#${gradId})` : (color ?? t.colors.primary);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={[{ width: size, height: size }, style]}
      testID={testID}
    >
      <Svg width={size} height={size} style={{ transform: [{ rotate: '-90deg' }] }}>
        {stops ? (
          <Defs>
            <SvgLinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              {stops.map((c, i) => (
                <Stop key={`${c}-${i}`} offset={stops.length === 1 ? 0 : i / (stops.length - 1)} stopColor={c} />
              ))}
            </SvgLinearGradient>
          </Defs>
        ) : null}
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor ?? t.colors.track} strokeWidth={strokeWidth} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={dashOffset}
        />
      </Svg>
      {children ? (
        <View style={[StyleSheet.absoluteFill, styles.center, { padding: strokeWidth + t.spacing.sm }]} pointerEvents="box-none">
          {children}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});

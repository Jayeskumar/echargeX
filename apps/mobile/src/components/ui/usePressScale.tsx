import React, { useCallback, useMemo, useState } from 'react';
import { Animated, Pressable, type GestureResponderEvent, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '@/theme';

import { useReducedMotion } from './useReducedMotion';

export interface PressScale {
  /** Spread onto an `Animated.View` (or merge into its style array). */
  animatedStyle: { transform: { scale: Animated.Value }[] };
  onPressIn: (e?: GestureResponderEvent) => void;
  onPressOut: (e?: GestureResponderEvent) => void;
}

/**
 * Springy "press-in" scale feedback driven on the native thread (RN Animated, native driver).
 * Respects the OS reduce-motion setting (no-op).
 *
 *   const press = usePressScale();
 *   <Pressable onPressIn={press.onPressIn} onPressOut={press.onPressOut}>
 *     <Animated.View style={[styles.tile, press.animatedStyle]}>…</Animated.View>
 *   </Pressable>
 */
export function usePressScale(to?: number): PressScale {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const target = to ?? t.motion.pressScale;

  const animate = useCallback(
    (value: number) => {
      if (reduceMotion) return;
      Animated.spring(scale, { toValue: value, useNativeDriver: true, speed: 40, bounciness: value === 1 ? 6 : 0 }).start();
    },
    [reduceMotion, scale],
  );

  const onPressIn = useCallback(() => animate(target), [animate, target]);
  const onPressOut = useCallback(() => animate(1), [animate]);
  const animatedStyle = useMemo(() => ({ transform: [{ scale }] }), [scale]);
  return { animatedStyle, onPressIn, onPressOut };
}

export interface PressableScaleProps extends Omit<PressableProps, 'style' | 'children'> {
  children: React.ReactNode;
  /** Style of the animated inner view (put background, radius, padding here). */
  style?: StyleProp<ViewStyle>;
  /** Style of the outer Pressable (layout in parent: flex, margins, width). */
  containerStyle?: StyleProp<ViewStyle>;
  /** Scale while pressed (default `theme.motion.pressScale` = 0.97). */
  scaleTo?: number;
}

/** Drop-in Pressable with scale feedback. Remember `accessibilityRole` + `accessibilityLabel`. */
export function PressableScale({ children, style, containerStyle, scaleTo, onPressIn, onPressOut, disabled, ...rest }: PressableScaleProps) {
  const press = usePressScale(scaleTo);
  return (
    <Pressable
      {...rest}
      disabled={disabled}
      style={containerStyle}
      onPressIn={(e) => {
        press.onPressIn(e);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        press.onPressOut(e);
        onPressOut?.(e);
      }}
    >
      <Animated.View style={[style, press.animatedStyle, disabled ? { opacity: 0.5 } : null]}>{children}</Animated.View>
    </Pressable>
  );
}

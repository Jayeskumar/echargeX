import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';

import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

import { Icon } from './Icon';
import type { SegmentOption } from './SegmentedControl';
import { Text } from './Text';
import { useReducedMotion } from './useReducedMotion';

export interface TabOption<T extends string> extends SegmentOption<T> {
  /** Count bubble next to the label. */
  count?: number;
}

export interface SegmentedTabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** `pill` = sliding filled pill on a track; `underline` = screen-level tabs. Default `pill`. */
  variant?: 'pill' | 'underline';
  /** Horizontally scrollable (many tabs); otherwise tabs share the width equally. */
  scrollable?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Tabs with an animated selection indicator. 44dp touch targets, `tablist`/`tab` semantics. */
export function SegmentedTabs<T extends string>({ options, value, onChange, variant = 'pill', scrollable = false, style, testID }: SegmentedTabsProps<T>) {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const [x] = useState(() => new Animated.Value(0));
  const [w] = useState(() => new Animated.Value(0));
  const active = layouts[value];

  useEffect(() => {
    if (!active) return;
    if (reduceMotion) {
      x.setValue(active.x);
      w.setValue(active.width);
      return;
    }
    const cfg = { duration: t.motion.normal, easing: Easing.out(Easing.cubic), useNativeDriver: false };
    const anim = Animated.parallel([Animated.timing(x, { toValue: active.x, ...cfg }), Animated.timing(w, { toValue: active.width, ...cfg })]);
    anim.start();
    return () => anim.stop();
  }, [active, reduceMotion, t.motion.normal, w, x]);

  const pill = variant === 'pill';
  const onLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x: lx, width } = e.nativeEvent.layout;
    setLayouts((prev) => (prev[key]?.x === lx && prev[key]?.width === width ? prev : { ...prev, [key]: { x: lx, width } }));
  };

  const row = (
    <View
      accessibilityRole="tablist"
      testID={testID}
      style={[
        { flexDirection: 'row' },
        pill
          ? { backgroundColor: t.colors.surfaceAlt, borderRadius: t.radii.lg, padding: t.spacing.xs }
          : { borderBottomWidth: 1, borderBottomColor: t.colors.border },
        scrollable ? null : { alignSelf: 'stretch' },
      ]}
    >
      {active ? (
        <Animated.View
          pointerEvents="none"
          style={
            pill
              ? { position: 'absolute', top: t.spacing.xs, bottom: t.spacing.xs, left: x, width: w, borderRadius: t.radii.md, backgroundColor: t.colors.surfaceElevated, ...t.elevation(1) }
              : { position: 'absolute', bottom: -1, height: 3, left: x, width: w, borderRadius: 2, backgroundColor: t.colors.primary }
          }
        />
      ) : null}
      {options.map((o) => {
        const selected = o.value === value;
        const fg = selected ? (pill ? 'text' : 'primary') : 'textMuted';
        return (
          <Pressable
            key={o.value}
            onLayout={onLayout(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={o.count ? `${o.label}, ${o.count}` : o.label}
            onPress={() => {
              if (!selected) {
                haptics.selection();
                onChange(o.value);
              }
            }}
            testID={testID ? `${testID}-${o.value}` : undefined}
            style={{
              flex: scrollable ? undefined : 1,
              minHeight: t.layout.minTouchTarget - (pill ? 4 : 0),
              paddingHorizontal: t.spacing.md,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: t.spacing.xs + 2,
            }}
          >
            {o.icon ? <Icon name={o.icon} size={18} color={fg} /> : null}
            <Text variant="label" color={fg} weight={selected ? '700' : '600'} numberOfLines={1}>
              {o.label}
            </Text>
            {o.count ? (
              <View style={{ minWidth: 20, paddingHorizontal: 6, borderRadius: t.radii.pill, backgroundColor: selected ? t.colors.primary : t.colors.borderStrong, alignItems: 'center' }}>
                <Text variant="captionStrong" color={selected ? 'onPrimary' : 'text'} tabular>
                  {o.count}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );

  if (!scrollable) return <View style={style}>{row}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ flexGrow: 1 }}>
      {row}
    </ScrollView>
  );
}

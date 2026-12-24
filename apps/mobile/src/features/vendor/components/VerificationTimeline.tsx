import React from 'react';
import { View } from 'react-native';

import { Icon, Text } from '@/components/ui';
import { useTheme } from '@/theme';
import type { Tone } from '@/theme/tokens';

export type TimelineState = 'done' | 'current' | 'upcoming' | 'failed';

export interface TimelineStep {
  title: string;
  caption?: string;
  state: TimelineState;
}

const ICON: Record<TimelineState, string> = {
  done: 'check',
  current: 'progress-clock',
  upcoming: 'circle-small',
  failed: 'close',
};

const TONE: Record<TimelineState, Tone> = { done: 'success', current: 'warning', upcoming: 'neutral', failed: 'danger' };

/** Vertical status timeline (e.g. Submitted → Under review → Verified). */
export function VerificationTimeline({ steps }: { steps: TimelineStep[] }) {
  const t = useTheme();
  return (
    <View accessibilityRole="list">
      {steps.map((s, i) => {
        const tone = TONE[s.state];
        const last = i === steps.length - 1;
        return (
          <View
            key={s.title}
            accessible
            accessibilityRole="text"
            accessibilityLabel={`${s.title}. ${s.caption ?? ''}`}
            style={{ flexDirection: 'row', gap: t.spacing.md }}
          >
            <View style={{ alignItems: 'center', width: 28 }}>
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: t.colors.toneBg[tone],
                }}
              >
                <Icon name={ICON[s.state]} size={s.state === 'upcoming' ? 24 : 16} color={t.colors.toneFg[tone]} />
              </View>
              {!last ? (
                <View style={{ width: 2, flex: 1, minHeight: 20, backgroundColor: s.state === 'done' ? t.colors.success : t.colors.border }} />
              ) : null}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : t.spacing.lg, paddingTop: 3 }}>
              <Text variant="bodyStrong" color={s.state === 'upcoming' ? 'textMuted' : 'text'}>
                {s.title}
              </Text>
              {s.caption ? (
                <Text variant="caption" color="textMuted">
                  {s.caption}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

import React, { useMemo, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { Text } from '@/components/ui';
import { haptics } from '@/services/haptics';
import { useTheme } from '@/theme';

export interface BarDatum {
  /** Short axis label, e.g. "Mon". */
  label: string;
  /** Long label for screen readers & the selection readout, e.g. "Monday 14 Dec". */
  longLabel?: string;
  value: number;
  /** Optional sub-total drawn at the base of the bar in the secondary hue (e.g. commission within gross). */
  stack?: number;
}

export interface BarChartProps {
  data: BarDatum[];
  /** Full value formatting for the readout & accessibility ("1,240 kWh"). */
  formatValue: (v: number) => string;
  /** Compact formatting for the y-axis ("1.2K"). Defaults to formatValue. */
  formatAxis?: (v: number) => string;
  height?: number;
  /** Text shown when every value is zero. */
  emptyLabel?: string;
  testID?: string;
  /** Series names for stacked bars; renders a legend and enriches the readout. */
  legend?: { value: string; stack: string };
}

const AXIS_WIDTH = 44;
const X_LABEL_HEIGHT = 22;
const TOP_PAD = 22;
const BAR_RADIUS = 4;

/** Rounds up to a "nice" axis maximum (1, 2, 2.5, 5 × 10^n). */
export function niceMax(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const exp = Math.floor(Math.log10(max));
  const base = 10 ** exp;
  for (const m of [1, 2, 2.5, 5, 10]) {
    if (max <= m * base) return m * base;
  }
  return 10 * base;
}

/** Bar with rounded data-end (top) and square baseline anchor. */
export function barPath(x: number, y: number, w: number, h: number, r = BAR_RADIUS): string {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x},${y + h} L${x},${y + rr} Q${x},${y} ${x + rr},${y} L${x + w - rr},${y} Q${x + w},${y} ${x + w},${y + rr} L${x + w},${y + h} Z`;
}

/**
 * Small single-series bar chart (react-native-svg).
 * - One hue (theme primary); the selected bar is emphasised, others recede.
 * - Recessive grid (3 lines) with compact y-axis labels; x labels under each bar.
 * - Each bar has a full-height touch target (≥ 44 px wide when space allows) that selects it and
 *   announces "label: value"; a visible readout shows the selected value.
 */
/**
 * Keeps the selected bar's value label inside the chart: centred over the bar unless that would
 * overflow an edge, in which case it is anchored to that edge. Width is estimated from the glyph
 * count (SVG text cannot be measured before layout).
 */
export function valueLabelPosition(
  label: string,
  centerX: number,
  minX: number,
  maxX: number,
  fontSize: number,
): { x: number; textAnchor: 'start' | 'middle' | 'end' } {
  const half = (label.length * fontSize * 0.6) / 2;
  if (centerX + half > maxX - 2) return { x: maxX - 2, textAnchor: 'end' };
  if (centerX - half < minX) return { x: minX, textAnchor: 'start' };
  return { x: centerX, textAnchor: 'middle' };
}

export function BarChart({ data, formatValue, formatAxis, height = 180, emptyLabel, testID, legend }: BarChartProps) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(Math.max(0, data.length - 1));
  const sel = Math.min(selected, Math.max(0, data.length - 1));

  const max = useMemo(() => niceMax(Math.max(0, ...data.map((d) => d.value))), [data]);
  const allZero = data.every((d) => d.value <= 0);
  const plotW = Math.max(0, width - AXIS_WIDTH);
  const plotH = Math.max(0, height - X_LABEL_HEIGHT - TOP_PAD);
  const band = data.length > 0 ? plotW / data.length : 0;
  const barW = Math.max(6, Math.min(28, band * 0.56));
  const fmtAxis = formatAxis ?? formatValue;
  const ticks = [0, max / 2, max];
  const yFor = (v: number) => TOP_PAD + plotH - (v / max) * plotH;
  const axisFont = t.typography.overline.fontSize ?? 11;

  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));
  const current = data[sel];
  const describe = (d: BarDatum) =>
    legend && d.stack !== undefined ? `${legend.value} ${formatValue(d.value)}, ${legend.stack} ${formatValue(d.stack)}` : formatValue(d.value);

  return (
    <View testID={testID} style={{ gap: t.spacing.sm }}>
      <View style={{ height }} onLayout={onLayout}>
        {width > 0 ? (
          <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {ticks.map((v) => (
              <React.Fragment key={`tick-${v}`}>
                <Line
                  x1={AXIS_WIDTH}
                  x2={width}
                  y1={yFor(v)}
                  y2={yFor(v)}
                  stroke={v === 0 ? t.colors.borderStrong : t.colors.border}
                  strokeWidth={1}
                  strokeDasharray={v === 0 ? undefined : '3 4'}
                />
                <SvgText x={AXIS_WIDTH - 6} y={yFor(v) + axisFont / 3} fontSize={axisFont} fill={t.colors.textMuted} textAnchor="end">
                  {fmtAxis(v)}
                </SvgText>
              </React.Fragment>
            ))}
            {data.map((d, i) => {
              const h = (Math.max(0, d.value) / max) * plotH;
              const x = AXIS_WIDTH + band * i + (band - barW) / 2;
              const isSel = i === sel;
              const sh = d.stack !== undefined ? (Math.min(Math.max(0, d.stack), Math.max(0, d.value)) / max) * plotH : 0;
              return (
                <React.Fragment key={`${d.label}-${i}`}>
                  {h > 0 ? (
                    <Path
                      testID={`bar-${i}`}
                      d={barPath(x, TOP_PAD + plotH - h, barW, h)}
                      fill={t.colors.primary}
                      fillOpacity={isSel ? 1 : 0.45}
                    />
                  ) : null}
                  {sh > 0 ? (
                    <Path
                      testID={`bar-stack-${i}`}
                      d={`M${x},${TOP_PAD + plotH} L${x},${TOP_PAD + plotH - sh} L${x + barW},${TOP_PAD + plotH - sh} L${x + barW},${TOP_PAD + plotH} Z`}
                      fill={t.colors.secondary}
                      fillOpacity={isSel ? 1 : 0.55}
                    />
                  ) : null}
                  <SvgText
                    x={AXIS_WIDTH + band * i + band / 2}
                    y={height - 6}
                    fontSize={axisFont}
                    fontWeight={isSel ? '700' : '400'}
                    fill={isSel ? t.colors.text : t.colors.textMuted}
                    textAnchor="middle"
                  >
                    {d.label}
                  </SvgText>
                  {isSel && !allZero ? (
                    <SvgText
                      {...valueLabelPosition(fmtAxis(d.value), AXIS_WIDTH + band * i + band / 2, AXIS_WIDTH, width, axisFont + 1)}
                      y={Math.max(axisFont + 2, TOP_PAD + plotH - h - 6)}
                      fontSize={axisFont + 1}
                      fontWeight="700"
                      fill={t.colors.text}
                    >
                      {fmtAxis(d.value)}
                    </SvgText>
                  ) : null}
                </React.Fragment>
              );
            })}
          </Svg>
        ) : null}
        {/* Touch & accessibility layer: one full-height target per bar. */}
        <View style={{ position: 'absolute', left: AXIS_WIDTH, right: 0, top: 0, bottom: 0, flexDirection: 'row' }}>
          {data.map((d, i) => (
            <Pressable
              key={`hit-${d.label}-${i}`}
              testID={`bar-hit-${i}`}
              accessibilityRole="button"
              accessibilityState={{ selected: i === sel }}
              accessibilityLabel={`${d.longLabel ?? d.label}: ${describe(d)}`}
              onPress={() => {
                if (i !== sel) haptics.selection();
                setSelected(i);
              }}
              style={{ flex: 1 }}
            />
          ))}
        </View>
        {allZero && emptyLabel ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: AXIS_WIDTH, right: 0, top: TOP_PAD, height: plotH, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="caption" color="textMuted">
              {emptyLabel}
            </Text>
          </View>
        ) : null}
      </View>
      {legend ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.lg }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {[
            { key: 'value', label: legend.value, color: t.colors.primary },
            { key: 'stack', label: legend.stack, color: t.colors.secondary },
          ].map((l) => (
            <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
              <View style={{ width: 10, height: 10, borderRadius: t.radii.sm / 2, backgroundColor: l.color }} />
              <Text variant="caption" color="textMuted">
                {l.label}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {current ? (
        <Text variant="caption" color="textMuted" accessibilityLiveRegion="polite">
          {current.longLabel ?? current.label} · <Text variant="captionStrong">{formatValue(current.value)}</Text>
          {legend && current.stack !== undefined ? (
            <Text variant="caption" color="textMuted">
              {` · ${legend.stack} `}
              <Text variant="captionStrong">{formatValue(current.stack)}</Text>
            </Text>
          ) : null}
        </Text>
      ) : null}
    </View>
  );
}

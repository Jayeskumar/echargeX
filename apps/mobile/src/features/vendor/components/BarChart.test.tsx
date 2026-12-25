import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { toBarData } from '../dashboard/chartData';
import { formatCompact } from '../format';
import { BarChart, barPath, niceMax, valueLabelPosition } from './BarChart';

const data = [
  { label: 'Mon', longLabel: 'Monday', value: 12 },
  { label: 'Tue', longLabel: 'Tuesday', value: 0 },
  { label: 'Wed', longLabel: 'Wednesday', value: 30 },
];

async function layout(width = 320) {
  // Trigger onLayout so the SVG renders with a measured width.
  const host = screen.getByTestId('chart').children[0];
  if (host && typeof host !== 'string') await fireEvent(host, 'layout', { nativeEvent: { layout: { width, height: 180, x: 0, y: 0 } } });
}

describe('BarChart', () => {
  it('computes nice axis maxima and bar paths', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(7)).toBe(10);
    expect(niceMax(30)).toBe(50);
    expect(niceMax(180)).toBe(200);
    expect(niceMax(2400)).toBe(2500);
    expect(barPath(0, 10, 20, 50)).toMatch(/^M0,60 L0,14 Q0,10 4,10/);
    expect(formatCompact(1240)).toBe('1.2K');
  });

  it('renders one bar per non-zero value and an accessible target per day', async () => {
    await render(<BarChart testID="chart" data={data} formatValue={(v) => `${v} sessions`} />);
    await layout();
    expect(screen.getByTestId('bar-0', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByTestId('bar-1', { includeHiddenElements: true })).toBeNull(); // zero-height bars are not drawn
    expect(screen.getByTestId('bar-2', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByLabelText('Monday: 12 sessions')).toBeTruthy();
    expect(screen.getByLabelText('Tuesday: 0 sessions')).toBeTruthy();
    // Latest day is selected by default and read out.
    expect(screen.getByText('30 sessions')).toBeTruthy();
  });

  it('selects a bar on press and updates the readout', async () => {
    await render(<BarChart testID="chart" data={data} formatValue={(v) => `${v} sessions`} />);
    await layout();
    await fireEvent.press(screen.getByTestId('bar-hit-0'));
    expect(screen.getByText('12 sessions')).toBeTruthy();
    expect(screen.getByTestId('bar-hit-0').props.accessibilityState).toMatchObject({ selected: true });
  });

  it('shows the empty label when all values are zero', async () => {
    await render(<BarChart testID="chart" data={data.map((d) => ({ ...d, value: 0 }))} formatValue={String} emptyLabel="No activity" />);
    await layout();
    expect(screen.getByText('No activity')).toBeTruthy();
  });

  it('maps DailyMetric series to weekday labels', () => {
    expect(toBarData([{ date: '2026-12-21', value: 5 }])).toEqual([{ label: 'Mon', longLabel: 'Monday 21 Dec', value: 5 }]);
  });
});

describe('valueLabelPosition', () => {
  it('centres the label when it fits', () => {
    expect(valueLabelPosition('₹8K', 150, 40, 300, 12)).toEqual({ x: 150, textAnchor: 'middle' });
  });

  it('anchors to the right edge instead of overflowing it', () => {
    expect(valueLabelPosition('₹153.8K', 290, 40, 300, 12)).toEqual({ x: 298, textAnchor: 'end' });
  });

  it('anchors to the left edge instead of overlapping the axis', () => {
    expect(valueLabelPosition('₹153.8K', 45, 40, 300, 12)).toEqual({ x: 40, textAnchor: 'start' });
  });
});

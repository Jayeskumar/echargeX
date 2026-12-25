import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';
import { Text as RNText } from 'react-native';

import { colorSchemes, darkTheme, elevation, gradientSchemes, lightTheme } from '@/theme';

import { ActionGrid, ActionTile } from './ActionTile';
import { FadeIn, FadeInUp } from './FadeInUp';
import { GradientCard, HeroCard } from './GradientCard';
import { formatMoney, MoneyText } from './MoneyText';
import { ProgressRing } from './ProgressRing';
import { PromoBanner } from './PromoBanner';
import { SegmentedControl } from './SegmentedControl';
import { SegmentedTabs } from './SegmentedTabs';
import { Sheet } from './Sheet';
import { StatTile } from './StatTile';
import { Stepper, Timeline } from './Stepper';
import { PressableScale } from './usePressScale';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

describe('theme tokens', () => {
  it('defines category accents and gradients for both schemes', () => {
    for (const scheme of ['light', 'dark'] as const) {
      expect(Object.keys(colorSchemes[scheme].category)).toHaveLength(8);
      expect(gradientSchemes[scheme].wallet.length).toBeGreaterThanOrEqual(2);
    }
    expect(lightTheme.gradients).toBe(gradientSchemes.light);
    expect(darkTheme.gradients).toBe(gradientSchemes.dark);
  });

  it('uses deeper shadows in dark mode without changing the light defaults', () => {
    expect(elevation(2, '#000')).toMatchObject({ shadowOpacity: 0.1, elevation: 5 });
    expect(elevation(2, '#000', 'dark').shadowOpacity).toBeGreaterThan(0.3);
    expect(elevation(0, '#000', 'dark')).toEqual({});
  });
});

describe('formatMoney / MoneyText', () => {
  it('formats integer minor units', () => {
    expect(formatMoney(125000, 'INR')).toBe('₹1,250');
    expect(formatMoney(12550, 'INR')).toBe('₹125.50');
    expect(formatMoney(-999, 'USD')).toBe('-$9.99');
    expect(formatMoney(500, 'INR', { sign: 'always' })).toBe('+₹5');
    expect(formatMoney(Number.NaN, 'INR')).toBe('₹0');
  });

  it('renders tabular text with a spoken label', async () => {
    await render(<MoneyText amountMinor={250075} currency="INR" testID="money" />);
    const node = screen.getByTestId('money');
    expect(node.props.accessibilityLabel).toBe('₹2,500.75');
    expect(screen.getByText('₹2,500.75')).toBeTruthy();
  });
});

describe('GradientCard / HeroCard / PromoBanner', () => {
  it('pressable hero exposes a button with a combined label', async () => {
    const onPress = jest.fn();
    await render(<HeroCard eyebrow="Wallet" title="Balance" subtitle="Ready to charge" onPress={onPress} testID="hero" />);
    const btn = screen.getByRole('button', { name: 'Wallet. Balance. Ready to charge' });
    await fireEvent.press(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('static gradient card renders children', async () => {
    await render(
      <GradientCard gradient="wallet">
        <RNText>inside</RNText>
      </GradientCard>,
    );
    expect(screen.getByText('inside')).toBeTruthy();
  });

  it('promo banner supports dismiss', async () => {
    const onDismiss = jest.fn();
    await render(<PromoBanner title="Earn 2x" message="On weekend sessions" ctaLabel="View offer" onPress={jest.fn()} onDismiss={onDismiss} testID="promo" />);
    expect(screen.getByRole('button', { name: 'Earn 2x. On weekend sessions. View offer' })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('promo-dismiss'));
    expect(onDismiss).toHaveBeenCalled();
    expect(screen.getByTestId('promo-dismiss').props.accessibilityLabel).toBe('Close');
  });
});

describe('StatTile', () => {
  it('summarises label, value and delta for screen readers', async () => {
    await render(<StatTile label="Earnings" value="₹12,400" icon="cash" delta={{ label: '+12%', direction: 'up' }} testID="stat" />);
    expect(screen.getByTestId('stat').props.accessibilityLabel).toBe('Earnings, ₹12,400, +12%');
  });

  it('is a button when pressable', async () => {
    const onPress = jest.fn();
    await render(<StatTile label="Sessions" value={42} category="BATTERY_SWAP" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sessions, 42' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('ProgressRing', () => {
  it('exposes progressbar semantics with a clamped value', async () => {
    await render(
      <ProgressRing progress={1.4} accessibilityLabel="Battery" gradient="brand" testID="ring">
        <RNText>100%</RNText>
      </ProgressRing>,
    );
    const ring = screen.getByTestId('ring');
    expect(ring.props.accessibilityRole).toBe('progressbar');
    expect(ring.props.accessibilityValue).toEqual({ min: 0, max: 100, now: 100 });
    expect(screen.getByText('100%')).toBeTruthy();
  });
});

describe('ActionTile / ActionGrid', () => {
  it('renders labelled buttons and pads incomplete rows', async () => {
    const onPress = jest.fn();
    await render(
      <ActionGrid columns={4}>
        <ActionTile icon="ev-station" label="Charge" onPress={onPress} category="CHARGING_NETWORK" />
        <ActionTile icon="battery-sync" label="Swap" onPress={jest.fn()} badge="New" />
      </ActionGrid>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Charge' }));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Swap, New' })).toBeTruthy();
  });
});

describe('Sheet', () => {
  it('renders title, content and closes from the close button', async () => {
    const onClose = jest.fn();
    await render(
      <Sheet visible onClose={onClose} title="Top up" testID="sheet">
        <RNText>body</RNText>
      </Sheet>,
    );
    expect(screen.getByRole('header', { name: 'Top up' })).toBeTruthy();
    expect(screen.getByText('body')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sheet-close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('ignores backdrop taps when not dismissible', async () => {
    const onClose = jest.fn();
    await render(
      <Sheet visible onClose={onClose} dismissible={false} testID="sheet">
        <RNText>body</RNText>
      </Sheet>,
    );
    await fireEvent.press(screen.getByTestId('sheet-backdrop'));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByTestId('sheet-close')).toBeNull();
  });
});

describe('Stepper / Timeline', () => {
  const steps = [
    { key: 'a', title: 'Booked', status: 'complete' as const, meta: '10:02' },
    { key: 'b', title: 'Charging', status: 'current' as const },
    { key: 'c', title: 'Paid', status: 'upcoming' as const },
  ];
  it('stepper reports position', async () => {
    await render(<Stepper steps={steps} />);
    const bar = screen.getByRole('progressbar');
    expect(bar.props.accessibilityValue).toEqual({ min: 1, max: 3, now: 2 });
    expect(bar.props.accessibilityLabel).toBe('Charging');
  });
  it('timeline labels each step', async () => {
    await render(<Timeline steps={steps} />);
    expect(screen.getByLabelText('Booked, 10:02')).toBeTruthy();
  });
});

describe('SegmentedTabs / SegmentedControl', () => {
  it('switches tabs and exposes selection', async () => {
    const onChange = jest.fn();
    const options = [
      { value: 'all', label: 'All' },
      { value: 'open', label: 'Open', count: 3 },
    ] as const;
    await render(<SegmentedTabs options={[...options]} value="all" onChange={onChange} variant="underline" testID="tabs" />);
    expect(screen.getByRole('tab', { name: 'All' }).props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByRole('tab', { name: 'Open, 3' }));
    expect(onChange).toHaveBeenCalledWith('open');
  });

  it('segmented control keeps its API and adds testIDs', async () => {
    const onChange = jest.fn();
    await render(<SegmentedControl options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} value="a" onChange={onChange} testID="seg" />);
    await fireEvent.press(screen.getByTestId('seg-b'));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('motion helpers', () => {
  it('FadeInUp / FadeIn / PressableScale render children', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <FadeInUp index={2}>
          <RNText>rise</RNText>
        </FadeInUp>
        <FadeIn>
          <RNText>fade</RNText>
        </FadeIn>
        <PressableScale accessibilityRole="button" accessibilityLabel="Tap me" onPress={onPress}>
          <RNText>tap</RNText>
        </PressableScale>
      </>,
    );
    expect(screen.getByText('rise')).toBeTruthy();
    expect(screen.getByText('fade')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Tap me' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('resolveMapStyleUrl', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- keep the theme barrel import list above unchanged
  const { resolveMapStyleUrl, OPENFREEMAP_STYLES } = require('@/theme') as typeof import('@/theme');
  it('falls back to the OpenFreeMap dark style only when no dark style is configured', () => {
    const light = OPENFREEMAP_STYLES.liberty;
    expect(resolveMapStyleUrl('light', light, light)).toBe(light);
    expect(resolveMapStyleUrl('dark', light, light)).toBe(OPENFREEMAP_STYLES.dark);
    expect(resolveMapStyleUrl('dark', light, 'https://example.com/dark.json')).toBe('https://example.com/dark.json');
    expect(resolveMapStyleUrl('dark', 'https://example.com/light.json', 'https://example.com/light.json')).toBe('https://example.com/light.json');
  });
});

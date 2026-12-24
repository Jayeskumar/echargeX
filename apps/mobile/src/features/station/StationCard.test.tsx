import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import React from 'react';

import { StationCard } from './StationCard';
import { makeStation } from './testFixtures';

describe('StationCard', () => {
  it('renders the key decision data for a driver', async () => {
    await render(<StationCard station={makeStation()} onPress={jest.fn()} brandColor="#00B37E" />);
    expect(screen.getByText('VoltGrid Forum Mall')).toBeTruthy();
    expect(screen.getByText('VoltGrid')).toBeTruthy();
    expect(screen.getByText('2.4 km')).toBeTruthy();
    expect(screen.getByText('3/4 available')).toBeTruthy();
    expect(screen.getByText('60 kW')).toBeTruthy();
    expect(screen.getByText('4.4 (23)')).toBeTruthy();
    expect(screen.getByText('24×7')).toBeTruthy();
  });

  it('exposes a single accessible summary and handles presses', async () => {
    const onPress = jest.fn();
    const station = makeStation();
    await render(<StationCard station={station} onPress={onPress} testID="card" />);
    const card = screen.getByTestId('card');
    expect(card.props.accessibilityLabel).toContain('VoltGrid Forum Mall by VoltGrid');
    expect(card.props.accessibilityLabel).toContain('3/4 available');
    expect(card.props.accessibilityLabel).toContain('Rated 4.4 from 23 reviews');
    await fireEvent.press(card);
    expect(onPress).toHaveBeenCalledWith(station);
  });

  it('shows closed state, unrated label and hides zero distance', async () => {
    await render(
      <StationCard
        station={makeStation({ isOpenNow: false, openingHours: { twentyFourSeven: false, periods: [] }, rating: { average: 0, count: 0 }, distanceKm: 0 })}
        onPress={jest.fn()}
      />,
    );
    expect(screen.getByText('Closed')).toBeTruthy();
    expect(screen.getByText('New')).toBeTruthy();
    expect(screen.queryByText(/ km$/)).toBeNull();
  });

  it('renders a favourite toggle when requested', async () => {
    const onToggle = jest.fn();
    const station = makeStation();
    await render(<StationCard station={station} onPress={jest.fn()} favorite={{ isFavorite: true, onToggle }} />);
    await fireEvent.press(screen.getByLabelText('Remove from saved'));
    expect(onToggle).toHaveBeenCalledWith(station);
  });
});

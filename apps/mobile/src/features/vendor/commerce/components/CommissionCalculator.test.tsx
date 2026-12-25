import { DEFAULT_COMMISSION_PLANS } from '@echargex/shared';
import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import '@/i18n';

import { renderWithProviders } from '../../testUtils';
import { CategoryGrid } from './CategoryGrid';
import { CommissionCalculator } from './CommissionCalculator';
import { PlanCard } from './PlanCard';

describe('commerce components', () => {
  it('shows what a partner keeps on ₹10,000 and updates with the sample', async () => {
    await renderWithProviders(<CommissionCalculator testID="calc" plan={DEFAULT_COMMISSION_PLANS.STARTER} />);
    expect(screen.getAllByText('₹8,820').length).toBeGreaterThan(0);
    expect(screen.getByText('−₹1,000')).toBeTruthy();
    expect(screen.getByText('−₹180')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('sample-10000000'));
    expect(screen.getAllByText('₹88,200').length).toBeGreaterThan(0);
  });

  it('applies a negotiated rate', async () => {
    await renderWithProviders(<CommissionCalculator plan={DEFAULT_COMMISSION_PLANS.GROWTH} overridePct={5} />);
    expect(screen.getAllByText('₹9,410').length).toBeGreaterThan(0);
  });

  it('selects plans and toggles categories', async () => {
    const onSelect = jest.fn();
    await renderWithProviders(<PlanCard plan={DEFAULT_COMMISSION_PLANS.GROWTH} onSelect={onSelect} testID="plan" badge="Most popular" />);
    expect(screen.getByText('Most popular')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('plan'));
    expect(onSelect).toHaveBeenCalled();

    const onChange = jest.fn();
    await renderWithProviders(<CategoryGrid value={['EV_SERVICE']} onChange={onChange} error="Pick one" />);
    expect(screen.getByText('Pick one')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('category-CHARGING_NETWORK'));
    expect(onChange).toHaveBeenCalledWith(['CHARGING_NETWORK', 'EV_SERVICE']);
  });
});

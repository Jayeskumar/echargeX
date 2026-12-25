import '@/i18n';

import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';

import { analytics } from '@/services/analytics';
import { usePreferencesStore } from '@/stores/preferences';

import OnboardingScreen from './OnboardingScreen';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) },
  Stack: { Screen: () => null },
}));

const mockRequestAndLocate = jest.fn(() => Promise.resolve(null));
jest.mock('@/stores/location', () => ({
  useLocationStore: { getState: () => ({ requestAndLocate: mockRequestAndLocate }) },
}));

beforeEach(() => {
  jest.clearAllMocks();
  // The dev logger mirrors analytics events to console.log; keep test output clean.
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  usePreferencesStore.setState({ onboardingCompleted: false });
});

async function goToLastSlide() {
  await render(<OnboardingScreen />);
  await fireEvent.press(screen.getByTestId('onboarding-skip'));
}

describe('OnboardingScreen', () => {
  it('shows three slides with Next advancing to the path chooser', async () => {
    await render(<OnboardingScreen />);
    expect(screen.getByText('Every EV brand. Every service. One app.')).toBeTruthy();
    expect(screen.getByText('Pay in one tap. Earn as you drive.')).toBeTruthy();
    expect(screen.getByText('List your business. Pay only when you earn.')).toBeTruthy();
    // Super-app services are announced as one group.
    expect(screen.getByLabelText(/Services in the app/)).toBeTruthy();
    expect(screen.getByTestId('onboarding-dots').props.accessibilityValue).toMatchObject({ now: 1, max: 3 });

    await fireEvent.press(screen.getByTestId('onboarding-next'));
    expect(screen.getByTestId('onboarding-dots').props.accessibilityValue).toMatchObject({ now: 2 });
    expect(screen.getByText('Get started')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('onboarding-next'));
    expect(screen.getByTestId('onboarding-paths')).toBeTruthy();
    expect(screen.queryByTestId('onboarding-next')).toBeNull();
    expect(screen.queryByTestId('onboarding-skip')).toBeNull();
    expect(usePreferencesStore.getState().onboardingCompleted).toBe(false);
  });

  it('Skip jumps straight to the path chooser', async () => {
    await goToLastSlide();
    expect(screen.getByTestId('onboarding-paths')).toBeTruthy();
    expect(screen.getByTestId('onboarding-dots').props.accessibilityValue).toMatchObject({ now: 3 });
  });

  it('"Explore as a driver" completes onboarding, opens explore and asks for location', async () => {
    const track = jest.spyOn(analytics, 'track');
    await goToLastSlide();
    await fireEvent.press(screen.getByTestId('onboarding-driver'));
    expect(usePreferencesStore.getState().onboardingCompleted).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/explore');
    expect(mockRequestAndLocate).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('onboarding_completed', expect.objectContaining({ path: 'driver' }));
  });

  it('operator path goes to vendor registration without prompting for location', async () => {
    await goToLastSlide();
    await fireEvent.press(screen.getByTestId('onboarding-vendor'));
    expect(usePreferencesStore.getState().onboardingCompleted).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/vendor/register');
    expect(mockRequestAndLocate).not.toHaveBeenCalled();
  });

  it('sign-in link completes onboarding and opens sign-in', async () => {
    await goToLastSlide();
    await fireEvent.press(screen.getByTestId('onboarding-sign-in'));
    expect(usePreferencesStore.getState().onboardingCompleted).toBe(true);
    expect(router.replace).toHaveBeenCalledWith('/sign-in');
  });
});

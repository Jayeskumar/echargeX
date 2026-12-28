import i18n from '@/i18n';

import { fireEvent, render, screen, within } from '@testing-library/react-native';
import React from 'react';

import { usePreferencesStore } from '@/stores/preferences';

import SettingsScreen from './SettingsScreen';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn() },
  Stack: { Screen: () => null },
}));

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageTag: 'en-IN', languageCode: 'en' }],
}));

jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted', canAskAgain: true })),
}));

jest.mock('@/api/hooks/me', () => ({
  useDeleteAccount: () => ({ mutateAsync: jest.fn(), isPending: false }),
}));

jest.mock('@/api/client', () => ({ getApi: jest.fn() }));
jest.mock('@/providers/queryClient', () => ({ queryClient: { clear: jest.fn() } }));

afterEach(async () => {
  usePreferencesStore.setState({ language: 'system' });
  await i18n.changeLanguage('en');
});

describe('SettingsScreen language picker', () => {
  it('shows the current language on the row', async () => {
    await render(<SettingsScreen />);
    const row = screen.getByTestId('settings-language');
    expect(row.props.accessibilityLabel).toBe('Language. System default · English');
    expect(screen.queryByText(/more languages/i)).toBeNull();
  });

  it('lists System default, English and हिन्दी, each in its own language, with the choice marked', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByTestId('settings-language'));

    const system = screen.getByTestId('language-option-system');
    const en = screen.getByTestId('language-option-en');
    const hi = screen.getByTestId('language-option-hi');
    expect(system.props.accessibilityState).toMatchObject({ checked: true });
    expect(en.props.accessibilityState).toMatchObject({ checked: false });
    expect(hi.props.accessibilityState).toMatchObject({ checked: false });

    expect(within(hi).getByText('हिन्दी')).toBeTruthy();
    expect(within(hi).getByText('Hindi')).toBeTruthy();
    expect(hi.props.accessibilityLabel).toBe('हिन्दी, Hindi');
    expect(hi.props.accessibilityRole).toBe('radio');
    expect(within(system).getByText('Uses your phone’s language: English')).toBeTruthy();
  });

  it('switches the whole UI to Hindi immediately and persists the choice', async () => {
    await render(<SettingsScreen />);
    await fireEvent.press(screen.getByTestId('settings-language'));
    await fireEvent.press(screen.getByTestId('language-option-hi'));

    expect(usePreferencesStore.getState().language).toBe('hi');
    expect(i18n.language).toBe('hi');
    // Re-rendered in place, no restart: section titles and the row itself are now Hindi.
    expect(await screen.findByText('भाषा')).toBeTruthy();
    expect(screen.getByText('प्राइवेसी')).toBeTruthy();
    expect(screen.getByTestId('settings-language').props.accessibilityLabel).toBe('भाषा. हिन्दी');

    // Back to English from the Hindi UI: English is listed by its own name, with the Hindi name below.
    await fireEvent.press(screen.getByTestId('settings-language'));
    const en = screen.getByTestId('language-option-en');
    expect(within(en).getByText('English')).toBeTruthy();
    expect(within(en).getByText('अंग्रेज़ी')).toBeTruthy();
    await fireEvent.press(en);
    expect(i18n.language).toBe('en');
    expect(await screen.findByText('Language')).toBeTruthy();
  });
});

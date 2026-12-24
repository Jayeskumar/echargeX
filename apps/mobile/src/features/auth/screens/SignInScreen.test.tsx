import '@/i18n';

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';

import SignInScreen from './SignInScreen';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories must use require
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => false) },
  Stack: { Screen: () => null },
  useLocalSearchParams: jest.fn(() => ({})),
}));

const mockLogin = {
  mutateAsync: jest.fn(),
  reset: jest.fn(),
  isPending: false,
  isError: false,
  error: null as unknown,
};
jest.mock('@/api/hooks/auth', () => ({ useLogin: () => mockLogin }));

const mockedParams = useLocalSearchParams as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockLogin.isError = false;
  mockLogin.error = null;
  mockLogin.mutateAsync.mockResolvedValue({ user: { id: 'u1', role: 'DRIVER' }, tokens: {} });
  mockedParams.mockReturnValue({});
});

describe('SignInScreen', () => {
  it('shows validation errors and does not call the API for an empty form', async () => {
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    expect(await screen.findByText('Enter your email address')).toBeTruthy();
    expect(screen.getByText('Enter your password')).toBeTruthy();
    expect(mockLogin.mutateAsync).not.toHaveBeenCalled();
  });

  it('rejects an invalid email', async () => {
    await render(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), 'driver@');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'secret');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    expect(await screen.findByText('Enter a valid email address')).toBeTruthy();
    expect(mockLogin.mutateAsync).not.toHaveBeenCalled();
  });

  it('fills demo credentials in one tap and signs in, routing home by role', async () => {
    await render(<SignInScreen />);
    expect(screen.getByTestId('demo-accounts')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('demo-fill-VENDOR_ADMIN'));
    expect(screen.getByTestId('sign-in-email').props.value).toBe('vendor@echargex.demo');
    expect(screen.getByTestId('sign-in-password').props.value).toBe('Demo@1234');

    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    await waitFor(() => expect(mockLogin.mutateAsync).toHaveBeenCalledWith({ email: 'vendor@echargex.demo', password: 'Demo@1234' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });

  it('normalises the email and honours a safe redirect param', async () => {
    mockedParams.mockReturnValue({ redirect: '/station/st-1' });
    await render(<SignInScreen />);
    await fireEvent.changeText(screen.getByTestId('sign-in-email'), '  Driver@ECHARGEX.demo ');
    await fireEvent.changeText(screen.getByTestId('sign-in-password'), 'Demo@1234');
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    await waitFor(() => expect(mockLogin.mutateAsync).toHaveBeenCalledWith({ email: 'driver@echargex.demo', password: 'Demo@1234' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/station/st-1'));
  });

  it('ignores unsafe redirects', async () => {
    mockedParams.mockReturnValue({ redirect: 'https://evil.example' });
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByTestId('demo-fill-DRIVER'));
    await fireEvent.press(screen.getByTestId('sign-in-submit'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });

  it('renders the API error and stays on the screen when sign-in fails', async () => {
    mockLogin.isError = true;
    mockLogin.error = new Error('Email or password is incorrect');
    await render(<SignInScreen />);
    expect(screen.getByText('Email or password is incorrect')).toBeTruthy();
  });

  it('continues as guest to explore', async () => {
    await render(<SignInScreen />);
    await fireEvent.press(screen.getByText('Continue as guest'));
    expect(router.replace).toHaveBeenCalledWith('/explore');
  });
});

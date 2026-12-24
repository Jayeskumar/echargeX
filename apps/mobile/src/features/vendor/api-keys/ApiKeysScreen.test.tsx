import type { ApiKey, CreatedApiKey } from '@echargex/shared';
import { act, fireEvent, screen } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';

import { renderWithProviders } from '../testUtils';

import { ApiKeysScreen, curlExample } from './ApiKeysScreen';

const mockCreate = jest.fn();
const mockRevoke = jest.fn();
let mockStatus = 'APPROVED';

const keys: ApiKey[] = [
  {
    id: 'k1',
    vendorId: 'v1',
    label: 'Production CSMS',
    prefix: 'ecx_live_3f9a',
    scopes: ['status:write'],
    createdAt: '2026-11-01T10:00:00Z',
    lastUsedAt: '2026-12-20T10:00:00Z',
  },
  {
    id: 'k2',
    vendorId: 'v1',
    label: 'Old staging key',
    prefix: 'ecx_live_0000',
    scopes: ['stations:read'],
    createdAt: '2026-01-01T10:00:00Z',
    revokedAt: '2026-06-01T10:00:00Z',
  },
];

jest.mock('@/api/hooks/vendor', () => ({
  useApiKeys: () => ({ data: keys, isPending: false, isError: false, isRefetching: false, refetch: jest.fn() }),
  useCreateApiKey: () => ({ mutate: mockCreate, isPending: false }),
  useRevokeApiKey: () => ({ mutate: mockRevoke, isPending: false }),
  useMyVendor: () => ({ data: { status: mockStatus } }),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));

describe('ApiKeysScreen', () => {
  beforeEach(() => {
    mockCreate.mockReset();
    mockRevoke.mockReset();
    mockStatus = 'APPROVED';
  });

  it('builds a ready-to-copy curl example for the status endpoint', () => {
    const curl = curlExample('ecx_live_abc');
    expect(curl).toContain('PUT');
    expect(curl).toContain('/integrations/connectors/IN*ECX*E1001*1/status');
    expect(curl).toContain('X-API-Key: ecx_live_abc');
  });

  it('lists active and revoked keys with an example using the active prefix', async () => {
    await renderWithProviders(<ApiKeysScreen />);
    expect(screen.getByText('Production CSMS')).toBeTruthy();
    expect(screen.getByText('Old staging key')).toBeTruthy();
    expect(screen.getByText('Revoked')).toBeTruthy();
    expect(screen.getByText(/X-API-Key: ecx_live_3f9a/)).toBeTruthy();
    // Revoked keys have no revoke action.
    expect(screen.queryByTestId('api-key-revoke-k2')).toBeNull();
  });

  it('confirms before revoking', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await renderWithProviders(<ApiKeysScreen />);
    await fireEvent.press(screen.getByTestId('api-key-revoke-k1'));
    expect(alert).toHaveBeenCalled();
    const buttons = alert.mock.calls[0]![2]!;
    await act(async () => {
      buttons[1]!.onPress!();
    });
    expect(mockRevoke).toHaveBeenCalledWith('k1', expect.any(Object));
    alert.mockRestore();
  });

  it('creates a key and shows the secret once', async () => {
    await renderWithProviders(<ApiKeysScreen />);
    await fireEvent.press(screen.getByTestId('api-key-create'));
    await fireEvent.changeText(screen.getByTestId('api-key-label'), 'Fleet depot');
    await fireEvent.press(screen.getByTestId('api-key-generate'));
    expect(mockCreate).toHaveBeenCalledWith({ label: 'Fleet depot', scopes: ['status:write', 'stations:read'] }, expect.any(Object));
    const created: CreatedApiKey = { ...keys[0]!, id: 'k3', label: 'Fleet depot', secret: 'ecx_live_SECRET_123' };
    await act(async () => {
      mockCreate.mock.calls[0]![1].onSuccess(created);
    });
    expect(screen.getByText('ecx_live_SECRET_123')).toBeTruthy();
    expect(screen.getByText("You won't see this key again")).toBeTruthy();
  });

  it('blocks key creation until the business is verified', async () => {
    mockStatus = 'PENDING';
    await renderWithProviders(<ApiKeysScreen />);
    expect(screen.getByText('API keys are available once your business is verified.')).toBeTruthy();
    expect(screen.getByTestId('api-key-create').props.accessibilityState).toMatchObject({ disabled: true });
  });
});

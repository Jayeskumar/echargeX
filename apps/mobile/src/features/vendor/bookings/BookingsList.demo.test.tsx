import '@/i18n';

import { DEMO_PASSWORD } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, screen } from '@testing-library/react-native';
import React from 'react';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import { useSessionStore } from '@/stores/session';

import { formatMinor } from '../commerce/money';
import { renderWithProviders } from '../testUtils';
import { BookingsList, sortBookings } from './BookingsList';

/** Partner Inbox → Bookings with the seeded demo reviews and cancellations (real backend + hooks). */
jest.mock('@/services/logger', () => ({ logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } }));

function memoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    multiGet: async (keys) => keys.map((k) => [k, map.get(k) ?? null] as const),
    multiSet: async (pairs) => pairs.forEach(([k, v]) => map.set(k, v)),
    multiRemove: async (keys) => keys.forEach((k) => map.delete(k)),
    getAllKeys: async () => [...map.keys()],
  };
}

let backend: MockBackend;
const T = { timeout: 5000 };

beforeEach(async () => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  const session = await backend.api.auth.login({ email: 'service.partner@echargex.demo', password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
});
afterAll(() => setApiForTesting(null));

describe('BookingsList (demo backend)', () => {
  it("shows drivers' stars and comments, and who cancelled", async () => {
    const completed = sortBookings(await backend.api.vendorPortal.listBookings('COMPLETED'));
    const firstReviewed = completed.find((b) => b.review?.comment);
    expect(firstReviewed).toBeDefined();
    const cancelled = (await backend.api.vendorPortal.listBookings('CANCELLED')).find((b) => b.cancelledBy === 'DRIVER');
    expect(cancelled).toBeDefined();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
    await renderWithProviders(
      <QueryClientProvider client={qc}>
        <BookingsList />
      </QueryClientProvider>,
    );
    await fireEvent.press(await screen.findByTestId('choice-COMPLETED', {}, T));
    expect(await screen.findByTestId(`booking-${firstReviewed!.id}-review`, {}, T)).toBeTruthy();
    expect(screen.getAllByText(`“${firstReviewed!.review!.comment}”`).length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByTestId('choice-CANCELLED'));
    expect(await screen.findByText('Cancelled by driver', {}, T)).toBeTruthy();
    if (cancelled!.refundedMinor) {
      expect(screen.getByText(`${formatMinor(cancelled!.refundedMinor, cancelled!.currency)} refunded to driver`)).toBeTruthy();
    }
  });
});

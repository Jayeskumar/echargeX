import { DEMO_PASSWORD, type ServiceBooking } from '@echargex/shared';
import { QueryClient, QueryClientProvider, type QueryKey } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import React from 'react';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import { useSessionStore } from '@/stores/session';

import {
  queryKeys,
  useBooking,
  useChangeCommissionPlan,
  usePayoutAccount,
  useReviewBooking,
  useServiceReviews,
  useSetPayoutAccount,
} from './index';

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
let qc: QueryClient;
let invalidated: QueryKey[];

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

async function signIn(email: string) {
  const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
  // Mounted hooks re-render on a session change.
  await act(async () => {
    useSessionStore.setState({ user: session.user, tokens: session.tokens });
  });
}

beforeEach(() => {
  backend = createMockBackend(authBridge, { latencyMs: 0, storage: memoryStorage(), liveStatusDrift: false, persistDebounceMs: 0 });
  setApiForTesting(backend.api);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } } });
  invalidated = [];
  const original = qc.invalidateQueries.bind(qc);
  jest.spyOn(qc, 'invalidateQueries').mockImplementation((filters, options) => {
    if (filters?.queryKey) invalidated.push(filters.queryKey);
    return original(filters, options);
  });
});

afterEach(() => {
  qc.clear();
  setApiForTesting(null);
  useSessionStore.setState({ user: null, tokens: null });
});

async function unratedCompleted(): Promise<ServiceBooking> {
  const items = (await backend.api.bookings.list()).items.filter((b) => b.status === 'COMPLETED' && !b.review);
  return items[0]!;
}

describe('booking & review hooks', () => {
  it('useBooking loads one booking; useReviewBooking caches it and invalidates what a review touches', async () => {
    await signIn('driver@echargex.demo');
    const target = await unratedCompleted();
    const { result: booking } = await renderHook(() => useBooking(target.id), { wrapper });
    await waitFor(() => expect(booking.current.data?.id).toBe(target.id));

    const { result } = await renderHook(() => useReviewBooking(), { wrapper });
    let rated: ServiceBooking | undefined;
    await act(async () => {
      rated = await result.current.mutateAsync({ id: target.id, input: { rating: 5, comment: 'Spot on' } });
    });
    expect(rated?.review?.rating).toBe(5);
    expect(qc.getQueryData<ServiceBooking>(queryKeys.bookings.detail(target.id))?.review?.comment).toBe('Spot on');
    expect(invalidated).toEqual(
      expect.arrayContaining([
        queryKeys.bookings.list,
        queryKeys.services.detail(target.serviceId),
        queryKeys.services.searchAll,
        queryKeys.services.reviews(target.serviceId),
        queryKeys.vendorPortal.bookingsAll,
      ]),
    );
  });

  it('useBooking waits for an id and a session', async () => {
    const { result } = await renderHook(() => useBooking(undefined), { wrapper });
    expect(result.current.fetchStatus).toBe('idle');
  });

  it('useServiceReviews pages newest first', async () => {
    const services = (await backend.api.marketplace.searchServices({ pageSize: 100 })).items;
    let best = { id: '', total: 0 };
    for (const s of services) {
      const p = await backend.api.marketplace.serviceReviews(s.id);
      if (p.total > best.total) best = { id: s.id, total: p.total };
    }
    const { result } = await renderHook(() => useServiceReviews(best.id), { wrapper });
    await waitFor(() => expect(result.current.data?.pages[0]?.total).toBe(best.total));
    const first = result.current.data?.pages[0]?.items ?? [];
    expect(first.map((r) => r.createdAt)).toEqual([...first.map((r) => r.createdAt)].sort().reverse());
    expect(result.current.hasNextPage).toBe(best.total > 20);
    const { result: idle } = await renderHook(() => useServiceReviews(undefined), { wrapper });
    expect(idle.current.fetchStatus).toBe('idle');
  });
});

describe('partner plan & payout hooks', () => {
  it('useChangeCommissionPlan updates the vendor cache and invalidates vendor, earnings and admin lists', async () => {
    await signIn('service.partner@echargex.demo');
    const { result } = await renderHook(() => useChangeCommissionPlan(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ plan: 'STARTER' });
    });
    expect(qc.getQueryData<{ commissionPlan?: string }>(queryKeys.vendorPortal.vendor)?.commissionPlan).toBe('STARTER');
    expect(invalidated).toEqual(expect.arrayContaining([queryKeys.vendorPortal.vendor, queryKeys.vendorPortal.earningsAll, queryKeys.admin.vendorsAll]));
  });

  it('usePayoutAccount is partner-only; useSetPayoutAccount caches the masked account', async () => {
    await signIn('driver@echargex.demo');
    const { result: asDriver } = await renderHook(() => usePayoutAccount(), { wrapper });
    expect(asDriver.current.fetchStatus).toBe('idle');

    await signIn('pending.vendor@echargex.demo');
    const { result: account } = await renderHook(() => usePayoutAccount(), { wrapper });
    await waitFor(() => expect(account.current.isSuccess).toBe(true));
    expect(account.current.data).toBeNull();
    const { result: disabled } = await renderHook(() => usePayoutAccount({ enabled: false }), { wrapper });
    expect(disabled.current.fetchStatus).toBe('idle');

    const { result } = await renderHook(() => useSetPayoutAccount(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ method: 'UPI', accountHolderName: 'Rohan Kulkarni', upiId: 'rohan.k@okhdfc' });
    });
    await waitFor(() => expect(account.current.data?.upiIdMasked).toBe('ro****@okhdfc'));
    expect(invalidated).toEqual(expect.arrayContaining([queryKeys.vendorPortal.payoutAccount, queryKeys.vendorPortal.earningsAll]));
  });
});

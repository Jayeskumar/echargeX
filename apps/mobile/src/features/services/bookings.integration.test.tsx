/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock factories must use require() (they are hoisted above imports). */
import '@/i18n';

import { DEMO_PASSWORD, type PartnerService, type ServiceBooking } from '@echargex/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import React from 'react';
import { Alert, type AlertButton } from 'react-native';

import { authBridge, setApiForTesting } from '@/api/client';
import { createMockBackend, type KeyValueStorage, type MockBackend } from '@/api/mock';
import ActivityScreen from '@/features/driver/screens/ActivityScreen';
import HomeScreen from '@/features/home/HomeScreen';
import { formatMoneyMinor } from '@/features/wallet/money';
import { useSessionStore } from '@/stores/session';
import { useToastStore } from '@/stores/toast';

import BookingDetailsScreen from './BookingDetailsScreen';
import { buildBookingDays } from './bookingLogic';
import ServiceDetailsScreen from './ServiceDetailsScreen';
import ServiceReviewsScreen from './ServiceReviewsScreen';

/** Booking details, rating and service reviews against the real on-device demo backend and hooks. */
jest.mock('@/services/logger', () => ({
  logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: false })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(async () => null),
  Accuracy: { Balanced: 3 },
}));
const mockParams: Record<string, string | undefined> = {};
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  return {
    router: {
      push: jest.fn(),
      back: jest.fn(),
      replace: jest.fn(),
      navigate: jest.fn(),
      dismissTo: jest.fn(),
      setParams: jest.fn(),
      canGoBack: () => true,
    },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/bookings/x',
    useFocusEffect: jest.fn(),
    Stack: { Screen: () => <View /> },
  };
});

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
const wrap = (ui: React.ReactElement) => {
  // gcTime Infinity on mutations too: the default 5-min mutation GC timer would keep Jest alive.
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { gcTime: Infinity } },
  });
  return <QueryClientProvider client={qc}>{ui}</QueryClientProvider>;
};
const T = { timeout: 5000 };
const DAY = 86_400_000;

async function signIn(email: string) {
  const session = await backend.api.auth.login({ email, password: DEMO_PASSWORD });
  useSessionStore.setState({ user: session.user, tokens: session.tokens });
}
const signInDriver = () => signIn('driver@echargex.demo');
const signInPartner = () => signIn('service.partner@echargex.demo');

/** Cheapest published service of the demo service partner (MotoMend, EV_SERVICE). */
async function partnerService(): Promise<PartnerService> {
  await signInPartner();
  const [service] = (await backend.api.vendorPortal.listServices())
    .filter((s) => s.isPublished)
    .sort((a, b) => a.priceMinor - b.priceMinor);
  if (!service) throw new Error('demo partner has no published service');
  return service;
}

async function bookAsDriver(service: PartnerService, inMs = DAY): Promise<ServiceBooking> {
  await signInDriver();
  await backend.api.wallet.topUp({ amountMinor: 5000_00, method: 'UPI' });
  return backend.api.bookings.create({
    serviceId: service.id,
    scheduledAt: new Date(Date.now() + inMs).toISOString(),
    address: '12 MG Road, Bengaluru',
    notes: 'Gate 2',
  });
}

/** A booking the partner has started and finished; leaves the driver signed in. */
async function completedBooking() {
  const service = await partnerService();
  const booking = await bookAsDriver(service);
  await signInPartner();
  await backend.api.vendorPortal.updateBookingStatus(booking.id, { status: 'IN_PROGRESS' });
  await backend.api.vendorPortal.updateBookingStatus(booking.id, { status: 'COMPLETED' });
  await signInDriver();
  return { service, booking };
}

beforeEach(() => {
  backend = createMockBackend(authBridge, {
    latencyMs: 0,
    storage: memoryStorage(),
    liveStatusDrift: false,
    persistDebounceMs: 0,
  });
  setApiForTesting(backend.api);
  useSessionStore.setState({ user: null, tokens: null });
  useToastStore.setState({ current: null });
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  jest.clearAllMocks();
});
afterAll(() => setApiForTesting(null));

describe('bookings & reviews (demo backend)', () => {
  it('opens a completed booking from Activity, shows its timeline, rates it and shows the review', async () => {
    const { booking } = await completedBooking();

    mockParams.tab = 'bookings';
    const activity = await render(wrap(<ActivityScreen />));
    expect(await screen.findByTestId(`booking-row-${booking.id}`, {}, T)).toBeTruthy();
    expect(screen.getByTestId(`booking-rate-${booking.id}`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId(`booking-open-${booking.id}`));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/[id]', params: { id: booking.id } });
    await activity.unmount();

    mockParams.id = booking.id;
    await render(wrap(<BookingDetailsScreen />));
    expect(await screen.findByTestId('booking-details', {}, T)).toBeTruthy();
    expect(screen.getByText(booking.serviceTitle)).toBeTruthy();
    expect(within(screen.getByTestId('booking-status')).getByText('Completed')).toBeTruthy();
    for (const step of ['Booked', 'In progress', 'Job done']) expect(screen.getByText(step)).toBeTruthy();
    expect(screen.getByText('12 MG Road, Bengaluru')).toBeTruthy();
    expect(
      within(screen.getByTestId('booking-payment')).getByText(
        formatMoneyMinor(booking.amountMinor, booking.currency),
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('booking-details-cancel')).toBeNull();

    await fireEvent.press(screen.getByTestId('booking-details-rate'));
    expect(await screen.findByTestId('rate-service-sheet', {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rate-service-submit'));
    expect(await screen.findByText('Pick a star rating', {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('4 stars'));
    expect(screen.getByText('Very good')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('rate-service-comment'), '  On time and very tidy work.  ');
    expect(screen.getByText('31/500')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rate-service-submit'));

    await waitFor(
      () => expect(useToastStore.getState().current?.message).toBe('Thanks! Your review is live.'),
      T,
    );
    const card = await screen.findByTestId('booking-your-review', {}, T);
    expect(within(card).getByText('On time and very tidy work.')).toBeTruthy();
    expect(screen.queryByTestId('booking-details-rate')).toBeNull();

    const saved = await backend.api.bookings.get(booking.id);
    expect(saved.review).toMatchObject({ rating: 4, comment: 'On time and very tidy work.' });
    await expect(backend.api.bookings.review(booking.id, { rating: 5 })).rejects.toMatchObject({
      code: 'CONFLICT',
    });
  });

  it('service details preview the latest reviews and "See all" lists them all', async () => {
    const { service, booking } = await completedBooking();
    await backend.api.bookings.review(booking.id, {
      rating: 5,
      comment: 'Fixed my scooter at home in an hour.',
    });

    mockParams.id = service.id;
    const details = await render(wrap(<ServiceDetailsScreen />));
    const section = await screen.findByTestId('service-reviews', {}, T);
    expect(await within(section).findByText('Fixed my scooter at home in an hour.', {}, T)).toBeTruthy();
    expect(within(section).getAllByTestId(/^service-review-/).length).toBeLessThanOrEqual(3);
    await fireEvent.press(screen.getByTestId('service-reviews-all'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/services/[id]/reviews',
      params: { id: service.id },
    });
    await details.unmount();

    await render(wrap(<ServiceReviewsScreen />));
    expect(await screen.findByText('Fixed my scooter at home in an hour.', {}, T)).toBeTruthy();
    expect(screen.getByTestId('service-reviews-summary')).toBeTruthy();
  });

  it('the all-reviews screen shows an empty state for a service nobody has rated', async () => {
    await signInPartner();
    const fresh = await backend.api.vendorPortal.createService({
      category: 'EV_SERVICE',
      title: 'Brake pad check',
      description: 'Front and rear brake pad inspection with a written report.',
      priceMinor: 299_00,
      durationMinutes: 30,
      serviceArea: 'Bengaluru',
      isPublished: true,
    });
    mockParams.id = fresh.id;
    await render(wrap(<ServiceReviewsScreen />));
    expect(
      await screen.findByText('Drivers can rate this service after a completed booking.', {}, T),
    ).toBeTruthy();
  });

  it('cancelling from details more than 2 h ahead refunds and the timeline says who cancelled', async () => {
    const service = await partnerService();
    const booking = await bookAsDriver(service, 2 * DAY);
    const amount = formatMoneyMinor(booking.amountMinor, booking.currency);

    mockParams.id = booking.id;
    await render(wrap(<BookingDetailsScreen />));
    expect(await screen.findByTestId('booking-details-cancel', {}, T)).toBeTruthy();
    expect(screen.queryByTestId('booking-details-rate')).toBeNull();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, message, buttons?: AlertButton[]) => {
      expect(message).toBe(`You will get a full refund of ${amount} to your wallet.`);
      buttons?.find((b) => b.style === 'destructive')?.onPress?.();
    });
    await fireEvent.press(screen.getByTestId('booking-details-cancel'));
    await waitFor(
      () => expect(useToastStore.getState().current?.message).toBe(`Booking cancelled · ${amount} refunded`),
      T,
    );
    alert.mockRestore();

    expect(
      await screen.findByText(`Cancelled by you · ${amount} refunded to your wallet`, {}, T),
    ).toBeTruthy();
    expect(within(screen.getByTestId('booking-refund')).getByText(`+${amount}`)).toBeTruthy();
    expect(screen.queryByTestId('booking-details-cancel')).toBeNull();
  });

  it('the booking sheet confirmation links to the new booking', async () => {
    const service = await partnerService();
    await signInDriver();
    await backend.api.wallet.topUp({ amountMinor: 5000_00, method: 'UPI' });
    mockParams.id = service.id;
    await render(wrap(<ServiceDetailsScreen />));
    await fireEvent.press(await screen.findByTestId('service-book', {}, T));
    expect(await screen.findByTestId('booking-sheet', {}, T)).toBeTruthy();
    const tomorrow = buildBookingDays(Date.now(), 2)[1]!;
    await fireEvent.press(screen.getByTestId(`day-${tomorrow.key}`));
    await fireEvent.press(await screen.findByTestId('slot-10:00', {}, T));
    await fireEvent.changeText(screen.getByTestId('booking-address'), '12 MG Road, Bengaluru');
    await fireEvent.press(screen.getByTestId('booking-submit'));
    await fireEvent.press(await screen.findByTestId('booking-view-details', {}, T));
    const [created] = (await backend.api.bookings.list()).items;
    expect(router.push).toHaveBeenCalledWith({ pathname: '/bookings/[id]', params: { id: created!.id } });
  });

  it('Home nudges the driver to rate a fresh completed booking, then hides the card', async () => {
    const { booking } = await completedBooking();
    await render(wrap(<HomeScreen />));
    const card = await screen.findByTestId('home-rate-prompt', {}, T);
    expect(within(card).getByText(`How was ${booking.serviceTitle}?`)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-rate-prompt-action'));
    expect(await screen.findByTestId('rate-service-sheet', {}, T)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('5 stars'));
    await fireEvent.press(screen.getByTestId('rate-service-submit'));
    await waitFor(() => expect(screen.queryByTestId('home-rate-prompt')).toBeNull(), T);
    expect((await backend.api.bookings.get(booking.id)).review?.rating).toBe(5);
  });
});

import type {
  BookingStatus,
  ChangeCommissionPlanRequest,
  ChargingSession,
  CreateBookingRequest,
  PayoutAccountInput,
  ServiceBooking,
  ServiceInput,
  ServiceReviewInput,
  ServiceSearchQuery,
  StartSessionRequest,
  TopUpRequest,
  UpdateBookingStatusRequest,
  UpdateVendorCommissionRequest,
  UUID,
} from '@echargex/shared';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';

import { selectIsSignedIn, useSessionStore } from '@/stores/session';

import { getApi } from '../client';
import { queryKeys, roundPoint } from './queryKeys';

const useIsVendor = () => useSessionStore((s) => s.user?.role === 'VENDOR_ADMIN' && !!s.tokens);
const useIsAdmin = () => useSessionStore((s) => s.user?.role === 'PLATFORM_ADMIN' && !!s.tokens);

const ACTIVE_POLL_MS = 5_000;
const LIVE_SESSION_POLL_MS = 3_000;

// ---------------------------------------------------------------------------
// Public marketplace
// ---------------------------------------------------------------------------

export function useCommissionPlans() {
  return useQuery({
    queryKey: queryKeys.commissionPlans,
    queryFn: () => getApi().marketplace.commissionPlans(),
    staleTime: 60 * 60_000,
  });
}

/** Partner service search. lat/lng are rounded to ~100 m to keep the cache stable. */
export function useServiceSearch(query: ServiceSearchQuery, opts: { enabled?: boolean } = {}) {
  const normalized: ServiceSearchQuery =
    typeof query.lat === 'number' && typeof query.lng === 'number'
      ? { ...query, ...roundPoint({ lat: query.lat, lng: query.lng }) }
      : query;
  return useQuery({
    queryKey: queryKeys.services.search(normalized),
    queryFn: () => getApi().marketplace.searchServices(normalized),
    placeholderData: keepPreviousData,
    staleTime: 60_000,
    enabled: opts.enabled ?? true,
  });
}

export function useService(id: UUID | undefined) {
  return useQuery({
    queryKey: queryKeys.services.detail(id ?? ''),
    queryFn: () => getApi().marketplace.getService(id!),
    enabled: !!id,
    staleTime: 60_000,
  });
}

/** Published reviews of a service, newest first (20 per page). */
export function useServiceReviews(serviceId?: UUID) {
  return useInfiniteQuery({
    queryKey: queryKeys.services.reviews(serviceId ?? ''),
    queryFn: ({ pageParam }) => getApi().marketplace.serviceReviews(serviceId!, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !!serviceId,
    staleTime: 60_000,
  });
}

// ---------------------------------------------------------------------------
// Wallet
// ---------------------------------------------------------------------------

export function useWallet() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({ queryKey: queryKeys.wallet.summary, queryFn: () => getApi().wallet.get(), enabled: signedIn });
}

export function useWalletTransactions() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useInfiniteQuery({
    queryKey: queryKeys.wallet.transactions,
    queryFn: ({ pageParam }) => getApi().wallet.transactions(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: signedIn,
  });
}

export function useTopUp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: TopUpRequest) => getApi().wallet.topUp(req),
    onSuccess: (result) => {
      qc.setQueryData(queryKeys.wallet.summary, result.wallet);
      qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    },
  });
}

// ---------------------------------------------------------------------------
// Charging sessions
// ---------------------------------------------------------------------------

const isLive = (s: ChargingSession | null | undefined) => s?.status === 'CHARGING' || s?.status === 'RESERVED';

/** The signed-in driver's RESERVED/CHARGING session (null when none). Polls every 5 s while live. */
export function useActiveSession() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({
    queryKey: queryKeys.sessions.active,
    queryFn: () => getApi().sessions.active(),
    enabled: signedIn,
    refetchInterval: (query) => (isLive(query.state.data) ? ACTIVE_POLL_MS : false),
  });
}

/** One session with live values. Polls every 3 s while CHARGING. */
export function useSession(id: UUID | undefined) {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({
    queryKey: queryKeys.sessions.detail(id ?? ''),
    queryFn: () => getApi().sessions.get(id!),
    enabled: signedIn && !!id,
    refetchInterval: (query) => (query.state.data?.status === 'CHARGING' ? LIVE_SESSION_POLL_MS : false),
  });
}

export function useSessions() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useInfiniteQuery({
    queryKey: queryKeys.sessions.list,
    queryFn: ({ pageParam }) => getApi().sessions.list(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: signedIn,
  });
}

/** Writes the latest session into the caches and refreshes everything a session touches. */
function onSessionChanged(qc: QueryClient, session: ChargingSession, opts: { money?: boolean } = {}) {
  qc.setQueryData(queryKeys.sessions.detail(session.id), session);
  qc.setQueryData(queryKeys.sessions.active, isLive(session) ? session : null);
  qc.invalidateQueries({ queryKey: queryKeys.sessions.list });
  // Connector status (AVAILABLE/RESERVED/OCCUPIED) is visible on station cards & detail.
  qc.invalidateQueries({ queryKey: queryKeys.stations.all });
  if (opts.money) {
    qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.earningsAll });
    qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.dashboard });
    qc.invalidateQueries({ queryKey: queryKeys.admin.revenueAll });
  }
}

export function useStartSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: StartSessionRequest) => getApi().sessions.start(req),
    onSuccess: (session) => onSessionChanged(qc, session),
  });
}

/** RESERVED -> CHARGING */
export function useBeginSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().sessions.begin(id),
    onSuccess: (session) => onSessionChanged(qc, session),
  });
}

export function useStopSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().sessions.stop(id),
    onSuccess: (session) => onSessionChanged(qc, session, { money: true }),
  });
}

export function useCancelSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().sessions.cancel(id),
    onSuccess: (session) => onSessionChanged(qc, session, { money: true }),
  });
}

// ---------------------------------------------------------------------------
// Service bookings (driver)
// ---------------------------------------------------------------------------

export function useBookings() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useInfiniteQuery({
    queryKey: queryKeys.bookings.list,
    queryFn: ({ pageParam }) => getApi().bookings.list(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: signedIn,
  });
}

/** One of the signed-in driver's bookings (timeline, review). */
export function useBooking(id?: UUID) {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({
    queryKey: queryKeys.bookings.detail(id ?? ''),
    queryFn: () => getApi().bookings.get(id!),
    enabled: signedIn && !!id,
  });
}

/** Rate a COMPLETED booking (once). Refreshes the booking, the service's rating and its reviews. */
export function useReviewBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: UUID; input: ServiceReviewInput }) => getApi().bookings.review(id, input),
    onSuccess: (booking: ServiceBooking) => {
      qc.setQueryData(queryKeys.bookings.detail(booking.id), booking);
      qc.invalidateQueries({ queryKey: queryKeys.bookings.list });
      qc.invalidateQueries({ queryKey: queryKeys.services.detail(booking.serviceId) });
      qc.invalidateQueries({ queryKey: queryKeys.services.searchAll });
      qc.invalidateQueries({ queryKey: queryKeys.services.reviews(booking.serviceId) });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.bookingsAll });
      // The partner's overall rating includes its services' ratings.
      qc.invalidateQueries({ queryKey: queryKeys.vendors.detail(booking.vendorId) });
    },
  });
}

function onBookingChanged(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: queryKeys.bookings.all });
  qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
  qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.bookingsAll });
  qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.earningsAll });
  qc.invalidateQueries({ queryKey: queryKeys.admin.revenueAll });
}

export function useCreateBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateBookingRequest) => getApi().bookings.create(req),
    onSuccess: () => onBookingChanged(qc),
  });
}

export function useCancelBooking() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().bookings.cancel(id),
    onSuccess: () => onBookingChanged(qc),
  });
}

// ---------------------------------------------------------------------------
// Partner portal: services, bookings, earnings, payouts
// ---------------------------------------------------------------------------

export function useVendorServices(opts: { enabled?: boolean } = {}) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.services,
    queryFn: () => getApi().vendorPortal.listServices(),
    enabled: isVendor && (opts.enabled ?? true),
  });
}

function onServicesChanged(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.services });
  qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.vendor });
  qc.invalidateQueries({ queryKey: queryKeys.services.all });
  qc.invalidateQueries({ queryKey: queryKeys.vendors.all });
}

export function useCreateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ServiceInput) => getApi().vendorPortal.createService(input),
    onSuccess: () => onServicesChanged(qc),
  });
}

export function useUpdateService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: UUID; input: ServiceInput }) => getApi().vendorPortal.updateService(id, input),
    onSuccess: (service) => {
      qc.setQueryData(queryKeys.services.detail(service.id), service);
      onServicesChanged(qc);
    },
  });
}

export function useDeleteService() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().vendorPortal.deleteService(id),
    onSuccess: (_d, id) => {
      qc.removeQueries({ queryKey: queryKeys.services.detail(id) });
      onServicesChanged(qc);
    },
  });
}

export function useVendorBookings(status?: BookingStatus) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.bookings(status),
    queryFn: () => getApi().vendorPortal.listBookings(status),
    enabled: isVendor,
    refetchInterval: 60_000,
  });
}

export function useUpdateBookingStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: UUID } & UpdateBookingStatusRequest) =>
      getApi().vendorPortal.updateBookingStatus(id, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.bookingsAll });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.earningsAll });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.payouts });
      qc.invalidateQueries({ queryKey: queryKeys.bookings.all });
      qc.invalidateQueries({ queryKey: queryKeys.wallet.all });
    },
  });
}

export function useVendorEarnings(days = 30) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.earnings(days),
    queryFn: () => getApi().vendorPortal.earnings(days),
    enabled: isVendor,
    staleTime: 30_000,
  });
}

export function useVendorPayouts() {
  const isVendor = useIsVendor();
  return useQuery({ queryKey: queryKeys.vendorPortal.payouts, queryFn: () => getApi().vendorPortal.payouts(), enabled: isVendor });
}

/**
 * Self-serve plan switch (see canChangePlanSelfServe). A blocked switch rejects with 409 CONFLICT;
 * read the reason / cooldown date with `getPlanChangeBlock(error)` from '@/api/errors'.
 */
export function useChangeCommissionPlan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: ChangeCommissionPlanRequest) => getApi().vendorPortal.changeCommissionPlan(req),
    onSuccess: (vendor) => {
      qc.setQueryData(queryKeys.vendorPortal.vendor, vendor);
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.vendor });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.earningsAll });
      qc.invalidateQueries({ queryKey: queryKeys.admin.vendorsAll });
      qc.invalidateQueries({ queryKey: queryKeys.vendors.detail(vendor.id) });
    },
  });
}

/** The partner's payout destination (masked); null until one is added. VENDOR_ADMIN only. */
export function usePayoutAccount(opts: { enabled?: boolean } = {}) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.payoutAccount,
    queryFn: () => getApi().vendorPortal.getPayoutAccount(),
    enabled: isVendor && (opts.enabled ?? true),
  });
}

/** Adds or replaces the payout account. VALIDATION_FAILED names the field (method, ifsc, …). */
export function useSetPayoutAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PayoutAccountInput) => getApi().vendorPortal.setPayoutAccount(input),
    onSuccess: (account) => {
      qc.setQueryData(queryKeys.vendorPortal.payoutAccount, account);
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.payoutAccount });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.earningsAll });
    },
  });
}

// ---------------------------------------------------------------------------
// Platform admin: revenue & commission
// ---------------------------------------------------------------------------

export function usePlatformRevenue(days = 30) {
  const isAdmin = useIsAdmin();
  return useQuery({
    queryKey: queryKeys.admin.revenue(days),
    queryFn: () => getApi().admin.revenue(days),
    enabled: isAdmin,
    staleTime: 30_000,
  });
}

export function useSetVendorCommission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...req }: { id: UUID } & UpdateVendorCommissionRequest) => getApi().admin.setVendorCommission(id, req),
    onSuccess: (vendor) => {
      qc.setQueryData(queryKeys.vendors.detail(vendor.id), vendor);
      qc.invalidateQueries({ queryKey: queryKeys.admin.all });
      qc.invalidateQueries({ queryKey: queryKeys.vendors.all });
    },
  });
}

import type {
  Connector,
  ConnectorStatus,
  CreateApiKeyRequest,
  IssueStatus,
  Station,
  StationInput,
  UUID,
} from '@echargex/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { analytics } from '@/services/analytics';
import { useSessionStore } from '@/stores/session';

import { getApi } from '../client';
import type { VendorProfileUpdate } from '../types';
import { queryKeys } from './queryKeys';

const useIsVendor = () => useSessionStore((s) => s.user?.role === 'VENDOR_ADMIN' && !!s.tokens);

export function useMyVendor() {
  const enabled = useIsVendor();
  return useQuery({ queryKey: queryKeys.vendorPortal.vendor, queryFn: () => getApi().vendorPortal.getMyVendor(), enabled });
}

export function useUpdateMyVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: VendorProfileUpdate) => getApi().vendorPortal.updateMyVendor(patch),
    onSuccess: (vendor) => {
      qc.setQueryData(queryKeys.vendorPortal.vendor, vendor);
      qc.invalidateQueries({ queryKey: queryKeys.vendors.all });
    },
  });
}

export function useVendorDashboard(options: { enabled?: boolean } = {}) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.dashboard,
    queryFn: () => getApi().vendorPortal.dashboard(),
    enabled: isVendor && (options.enabled ?? true),
    refetchInterval: 60_000,
  });
}

export function useVendorStations(options: { enabled?: boolean } = {}) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.stations,
    queryFn: () => getApi().vendorPortal.listStations(),
    enabled: isVendor && (options.enabled ?? true),
  });
}

export function useVendorStation(id: UUID | undefined) {
  const isVendor = useIsVendor();
  return useQuery({
    queryKey: queryKeys.vendorPortal.station(id ?? ''),
    queryFn: () => getApi().vendorPortal.getStation(id!),
    enabled: isVendor && !!id,
  });
}

function invalidateVendorAndPublic(qc: ReturnType<typeof useQueryClient>) {
  qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.all });
  qc.invalidateQueries({ queryKey: queryKeys.stations.all });
}

export function useCreateStation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: StationInput) => getApi().vendorPortal.createStation(input),
    onSuccess: (station) => {
      invalidateVendorAndPublic(qc);
      analytics.track('vendor_station_created', { station_id: station.id, connectors: station.connectors.length });
    },
  });
}

export function useUpdateStation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: UUID; input: StationInput }) => getApi().vendorPortal.updateStation(id, input),
    onSuccess: (station) => {
      qc.setQueryData(queryKeys.vendorPortal.station(station.id), station);
      invalidateVendorAndPublic(qc);
      analytics.track('vendor_station_updated', { station_id: station.id });
    },
  });
}

export function useDeleteStation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().vendorPortal.deleteStation(id),
    onSuccess: (_d, id) => {
      invalidateVendorAndPublic(qc);
      analytics.track('vendor_station_deleted', { station_id: id });
    },
  });
}

/** Optimistically flips a connector's live status in the vendor station cache. */
export function useSetConnectorStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ stationId, connectorId, status }: { stationId: UUID; connectorId: UUID; status: ConnectorStatus }) =>
      getApi().vendorPortal.setConnectorStatus(stationId, connectorId, status),
    onMutate: async ({ stationId, connectorId, status }) => {
      const key = queryKeys.vendorPortal.station(stationId);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<Station>(key);
      if (previous) {
        qc.setQueryData<Station>(key, {
          ...previous,
          connectors: previous.connectors.map((c: Connector) => (c.id === connectorId ? { ...c, status } : c)),
        });
      }
      return { previous, key };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(ctx.key, ctx.previous);
    },
    onSuccess: (_c, { stationId, status }) => analytics.track('vendor_connector_status_changed', { station_id: stationId, status }),
    onSettled: () => invalidateVendorAndPublic(qc),
  });
}

export function useVendorIssues() {
  const enabled = useIsVendor();
  return useQuery({ queryKey: queryKeys.vendorPortal.issues, queryFn: () => getApi().vendorPortal.issues(), enabled });
}

export function useUpdateIssue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: UUID; status: IssueStatus }) => getApi().vendorPortal.updateIssue(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.issues });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.dashboard });
    },
  });
}

export function useVendorReviews() {
  const enabled = useIsVendor();
  return useQuery({ queryKey: queryKeys.vendorPortal.reviews, queryFn: () => getApi().vendorPortal.reviews(), enabled });
}

export function useReplyToReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, message }: { reviewId: UUID; message: string }) =>
      getApi().vendorPortal.replyToReview(reviewId, message),
    onSuccess: (review) => {
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.reviews });
      qc.invalidateQueries({ queryKey: queryKeys.stations.reviews(review.stationId) });
    },
  });
}

export function useApiKeys() {
  const enabled = useIsVendor();
  return useQuery({ queryKey: queryKeys.vendorPortal.apiKeys, queryFn: () => getApi().vendorPortal.listApiKeys(), enabled });
}

export function useCreateApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateApiKeyRequest) => getApi().vendorPortal.createApiKey(req),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.apiKeys }),
  });
}

export function useRevokeApiKey() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: UUID) => getApi().vendorPortal.revokeApiKey(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.apiKeys }),
  });
}

/** Demo mode: instantly approve the signed-in vendor (simulates platform verification). */
export function useDemoApproveMyVendor() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => getApi().demo.approveMyVendor(),
    onSuccess: (vendor) => {
      qc.setQueryData(queryKeys.vendorPortal.vendor, vendor);
      invalidateVendorAndPublic(qc);
    },
  });
}

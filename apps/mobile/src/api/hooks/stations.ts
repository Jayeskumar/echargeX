import type {
  CreateIssueRequest,
  CreateReviewRequest,
  GeoPoint,
  StationSearchQuery,
  UUID,
} from '@echargex/shared';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { getApi } from '../client';
import { queryKeys, roundPoint } from './queryKeys';

/** Station search. The query center is rounded to ~100 m to keep the cache stable. */
export function useStationSearch(query: StationSearchQuery, options: { enabled?: boolean } = {}) {
  const normalized: StationSearchQuery = { ...query, center: roundPoint(query.center) };
  return useQuery({
    queryKey: queryKeys.stations.search(normalized),
    queryFn: () => getApi().stations.search(normalized),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
    enabled: options.enabled ?? true,
  });
}

export function useStation(id: UUID | undefined, from?: GeoPoint) {
  return useQuery({
    queryKey: queryKeys.stations.detailFrom(id ?? '', from),
    queryFn: () => getApi().stations.get(id!, from),
    enabled: !!id,
    staleTime: 15_000,
  });
}

export function useStationReviews(id: UUID | undefined) {
  return useInfiniteQuery({
    queryKey: queryKeys.stations.reviews(id ?? ''),
    queryFn: ({ pageParam }) => getApi().stations.reviews(id!, pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled: !!id,
  });
}

export function useAddReview(stationId: UUID) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: CreateReviewRequest) => getApi().stations.addReview(stationId, req),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.stations.reviews(stationId) });
      qc.invalidateQueries({ queryKey: queryKeys.stations.detail(stationId) });
      qc.invalidateQueries({ queryKey: ['stations', 'search'] });
    },
  });
}

export function useReportIssue(stationId: UUID) {
  return useMutation({
    mutationFn: (req: CreateIssueRequest) => getApi().stations.reportIssue(stationId, req),
  });
}

export function useVendors() {
  return useQuery({
    queryKey: queryKeys.vendors.all,
    queryFn: () => getApi().vendors.list(),
    staleTime: 5 * 60_000,
  });
}

export function useVendor(id: UUID | undefined) {
  return useQuery({
    queryKey: queryKeys.vendors.detail(id ?? ''),
    queryFn: () => getApi().vendors.get(id!),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

import type { GeoPoint, UpdateProfileRequest, UUID, VehicleInput } from '@echargex/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { analytics } from '@/services/analytics';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';

import { getApi } from '../client';
import { queryKeys } from './queryKeys';

export function useFavoriteIds() {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({
    queryKey: queryKeys.me.favoriteIds,
    queryFn: () => getApi().me.favoriteIds(),
    enabled: signedIn,
    staleTime: 60_000,
  });
}

export function useFavoriteStations(from?: GeoPoint) {
  const signedIn = useSessionStore(selectIsSignedIn);
  return useQuery({
    queryKey: queryKeys.me.favoriteStations(from),
    queryFn: () => getApi().me.favoriteStations(from),
    enabled: signedIn,
  });
}

/** Optimistic favourite toggle. Callers must ensure the user is signed in (prompt otherwise). */
export function useToggleFavorite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ stationId, favorite }: { stationId: UUID; favorite: boolean }) => {
      if (favorite) await getApi().me.addFavorite(stationId);
      else await getApi().me.removeFavorite(stationId);
    },
    onMutate: async ({ stationId, favorite }) => {
      await qc.cancelQueries({ queryKey: queryKeys.me.favoriteIds });
      const previous = qc.getQueryData<UUID[]>(queryKeys.me.favoriteIds);
      qc.setQueryData<UUID[]>(queryKeys.me.favoriteIds, (old = []) =>
        favorite ? Array.from(new Set([...old, stationId])) : old.filter((x) => x !== stationId),
      );
      return { previous };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.me.favoriteIds, ctx.previous);
    },
    onSuccess: (_d, { stationId, favorite }) => {
      analytics.track(favorite ? 'favorite_added' : 'favorite_removed', { station_id: stationId });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['me', 'favorites'] });
    },
  });
}

export function useUpdateProfile() {
  const setUser = useSessionStore((s) => s.setUser);
  return useMutation({
    mutationFn: (req: UpdateProfileRequest) => getApi().me.updateProfile(req),
    onSuccess: (user) => setUser(user),
  });
}

function useRefreshUser() {
  const setUser = useSessionStore((s) => s.setUser);
  const qc = useQueryClient();
  return async () => {
    const user = await getApi().auth.me();
    setUser(user);
    qc.setQueryData(queryKeys.me.profile, user);
  };
}

export function useAddVehicle() {
  const refresh = useRefreshUser();
  return useMutation({ mutationFn: (input: VehicleInput) => getApi().me.addVehicle(input), onSuccess: refresh });
}

export function useUpdateVehicle() {
  const refresh = useRefreshUser();
  return useMutation({
    mutationFn: ({ id, input }: { id: UUID; input: Partial<VehicleInput> }) => getApi().me.updateVehicle(id, input),
    onSuccess: refresh,
  });
}

export function useRemoveVehicle() {
  const refresh = useRefreshUser();
  return useMutation({ mutationFn: (id: UUID) => getApi().me.removeVehicle(id), onSuccess: refresh });
}

export function useDeleteAccount() {
  const clear = useSessionStore((s) => s.clear);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => getApi().me.deleteAccount(),
    onSuccess: () => {
      clear();
      qc.clear();
      analytics.track('account_deleted');
    },
  });
}

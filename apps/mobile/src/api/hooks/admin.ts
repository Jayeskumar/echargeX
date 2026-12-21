import type { UUID, VendorStatus } from '@echargex/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSessionStore } from '@/stores/session';

import { getApi } from '../client';
import { queryKeys } from './queryKeys';

const useIsAdmin = () => useSessionStore((s) => s.user?.role === 'PLATFORM_ADMIN' && !!s.tokens);

export function useAdminVendors(status?: VendorStatus) {
  const enabled = useIsAdmin();
  return useQuery({ queryKey: queryKeys.admin.vendors(status), queryFn: () => getApi().admin.listVendors(status), enabled });
}

export function useAdminStats() {
  const enabled = useIsAdmin();
  return useQuery({ queryKey: queryKeys.admin.stats, queryFn: () => getApi().admin.stats(), enabled });
}

export function useSetVendorStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: UUID; status: VendorStatus; reason?: string }) =>
      getApi().admin.setVendorStatus(id, status, reason),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.admin.all });
      qc.invalidateQueries({ queryKey: queryKeys.vendors.all });
      qc.invalidateQueries({ queryKey: queryKeys.stations.all });
    },
  });
}

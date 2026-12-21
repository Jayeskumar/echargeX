import type { LoginRequest, RegisterDriverRequest, RegisterVendorRequest } from '@echargex/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { analytics } from '@/services/analytics';
import { logger } from '@/services/logger';
import { selectIsSignedIn, useSessionStore } from '@/stores/session';

import { getApi } from '../client';
import { queryKeys } from './queryKeys';

export function useLogin() {
  const setSession = useSessionStore((s) => s.setSession);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: LoginRequest) => getApi().auth.login(req),
    onSuccess: (session) => {
      setSession(session);
      qc.invalidateQueries({ queryKey: queryKeys.me.all });
      qc.invalidateQueries({ queryKey: queryKeys.vendorPortal.all });
      analytics.identify(session.user.id, { role: session.user.role });
      analytics.track('auth_signed_in', { role: session.user.role });
    },
  });
}

export function useRegisterDriver() {
  const setSession = useSessionStore((s) => s.setSession);
  return useMutation({
    mutationFn: (req: RegisterDriverRequest) => getApi().auth.registerDriver(req),
    onSuccess: (session) => {
      setSession(session);
      analytics.identify(session.user.id, { role: session.user.role });
      analytics.track('auth_signed_up', { role: 'DRIVER' });
    },
  });
}

export function useRegisterVendor() {
  const setSession = useSessionStore((s) => s.setSession);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (req: RegisterVendorRequest) => getApi().auth.registerVendor(req),
    onSuccess: (result) => {
      setSession({ user: result.user, tokens: result.tokens });
      qc.setQueryData(queryKeys.vendorPortal.vendor, result.vendor);
      analytics.identify(result.user.id, { role: result.user.role });
      analytics.track('vendor_registered', { vendor_id: result.vendor.id });
    },
  });
}

export function useLogout() {
  const clear = useSessionStore((s) => s.clear);
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await getApi().auth.logout();
      } catch (e) {
        logger.warn('auth', 'Server logout failed; clearing local session anyway', e);
      }
    },
    onSettled: () => {
      clear();
      qc.removeQueries({ queryKey: queryKeys.me.all });
      qc.removeQueries({ queryKey: queryKeys.vendorPortal.all });
      qc.removeQueries({ queryKey: queryKeys.admin.all });
      analytics.track('auth_signed_out');
      analytics.identify(null);
    },
  });
}

/** Re-fetches the signed-in user's profile and keeps the session store in sync. */
export function useMe() {
  const signedIn = useSessionStore(selectIsSignedIn);
  const setUser = useSessionStore((s) => s.setUser);
  return useQuery({
    queryKey: queryKeys.me.profile,
    queryFn: async () => {
      const user = await getApi().auth.me();
      setUser(user);
      return user;
    },
    enabled: signedIn,
    staleTime: 60_000,
  });
}

export function useRequestPasswordReset() {
  return useMutation({ mutationFn: (email: string) => getApi().auth.requestPasswordReset(email) });
}

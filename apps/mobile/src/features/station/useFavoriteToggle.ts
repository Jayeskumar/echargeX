import type { UUID } from '@echargex/shared';
import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { getErrorMessage } from '@/api/errors';
import { useFavoriteIds, useToggleFavorite } from '@/api/hooks';
import { useRequireAuth } from '@/features/auth/useRequireAuth';
import { analytics } from '@/services/analytics';
import { haptics } from '@/services/haptics';
import { toast } from '@/stores/toast';

/** Favourite state + an auth-gated, optimistic toggle shared by details, list rows and the Saved tab. */
export function useFavoriteToggle() {
  const { t } = useTranslation('station');
  const requireAuth = useRequireAuth();
  const ids = useFavoriteIds();
  const mutation = useToggleFavorite();
  const favoriteIds = useMemo(() => new Set(ids.data ?? []), [ids.data]);

  const isFavorite = useCallback((id: UUID) => favoriteIds.has(id), [favoriteIds]);

  const { mutate } = mutation;
  const toggleFavorite = useCallback(
    (id: UUID) => {
      if (!requireAuth(t('auth.favorite'))) {
        analytics.track('auth_gate_shown', { reason: 'favourite' });
        return;
      }
      const favorite = !favoriteIds.has(id);
      haptics.success();
      mutate({ stationId: id, favorite }, { onError: (e) => toast.error(getErrorMessage(e)) });
    },
    [requireAuth, t, favoriteIds, mutate],
  );

  return { favoriteIds, isFavorite, toggleFavorite, isPending: mutation.isPending };
}

import type { PartnerCategory, PartnerService } from '@echargex/shared';
import { router } from 'expo-router';

/** Charging networks live on the map; every other category opens its marketplace list. */
export function openCategory(category: PartnerCategory | 'ALL') {
  if (category === 'CHARGING_NETWORK') {
    router.navigate('/explore');
    return;
  }
  router.push({ pathname: '/services/category/[category]', params: { category } });
}

export function openService(service: Pick<PartnerService, 'id'>) {
  router.push({ pathname: '/services/[id]', params: { id: service.id } });
}

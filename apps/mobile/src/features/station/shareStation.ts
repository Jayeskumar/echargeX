import type { StationSearchResult } from '@echargex/shared';
import type { TFunction } from 'i18next';
import { Share } from 'react-native';

import { analytics } from '@/services/analytics';
import { logger } from '@/services/logger';
import { toast } from '@/stores/toast';
import { formatPower, formatPricePerKwh } from '@/utils/format';

import { formatAddress, mapsLink } from './stationUtils';

/** Opens the native share sheet with a rich, human-readable station summary + Google Maps link. */
export async function shareStation(station: StationSearchResult, t: TFunction<'station'>, tDriver: TFunction<'driver'>): Promise<void> {
  const url = mapsLink(station);
  const message = t('share.message', {
    name: station.name,
    vendor: station.vendorName,
    address: formatAddress(station),
    availability:
      station.availability.total > 0
        ? tDriver('card.available', { available: station.availability.available, total: station.availability.total })
        : tDriver('card.noConnectors'),
    power: formatPower(station.maxPowerKw),
    price: formatPricePerKwh(station.minPricePerKwh, station.currency ?? undefined),
    mapsUrl: url,
  });
  try {
    const result = await Share.share({ message, title: t('share.title', { name: station.name }) }, { dialogTitle: t('share.title', { name: station.name }) });
    if (result.action === Share.sharedAction) {
      analytics.track('station_shared', { station_id: station.id, channel: result.activityType ?? null });
    }
  } catch (e) {
    logger.warn('station', 'Share failed', e);
    toast.error(t('share.failed'));
  }
}

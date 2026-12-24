import type { Connector, ConnectorType, StationAvailability, StationSearchResult } from '@echargex/shared';

import type { Tone } from '@/theme/tokens';

export function availabilityTone(status: StationAvailability): Tone {
  switch (status) {
    case 'AVAILABLE':
      return 'success';
    case 'BUSY':
      return 'warning';
    case 'OFFLINE':
      return 'danger';
    default:
      return 'neutral';
  }
}

/** Connectors grouped by type, preserving first-seen order and sorting each group by power (desc). */
export function groupConnectorsByType(connectors: Connector[]): { type: ConnectorType; connectors: Connector[] }[] {
  const groups = new Map<ConnectorType, Connector[]>();
  for (const c of connectors) {
    const list = groups.get(c.type);
    if (list) list.push(c);
    else groups.set(c.type, [c]);
  }
  return Array.from(groups, ([type, list]) => ({ type, connectors: [...list].sort((a, b) => b.maxPowerKw - a.maxPowerKw) }));
}

/** Google Maps universal link — opens the app when installed, the web otherwise. */
export function mapsLink(station: Pick<StationSearchResult, 'location'>): string {
  return `https://www.google.com/maps/search/?api=1&query=${station.location.lat},${station.location.lng}`;
}

export function formatAddress(station: Pick<StationSearchResult, 'address'>): string {
  const a = station.address;
  return [a.line1, a.line2, a.city, a.postalCode].filter(Boolean).join(', ');
}

/** Coarse distance bucket for analytics (never send raw distances). */
export function distanceBucket(km: number): string {
  if (!Number.isFinite(km) || km <= 0) return 'unknown';
  if (km < 1) return '<1km';
  if (km < 5) return '1-5km';
  if (km < 10) return '5-10km';
  if (km < 25) return '10-25km';
  return '25km+';
}

/** Most recent connector status timestamp — "data updated 3 min ago". */
export function latestStatusAt(connectors: Pick<Connector, 'lastStatusAt'>[]): string | null {
  let best: string | null = null;
  for (const c of connectors) if (!best || c.lastStatusAt > best) best = c.lastStatusAt;
  return best;
}

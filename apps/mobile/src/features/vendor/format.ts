import type { Connector, IssueReport, Station } from '@echargex/shared';
import { CONNECTOR_META, POWER_TYPE_META } from '@echargex/shared';

import { formatPower } from '@/utils/format';

const intFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const decFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });

export function formatInt(n: number): string {
  return Number.isFinite(n) ? intFormatter.format(Math.round(n)) : '–';
}

export function formatDecimal(n: number): string {
  return Number.isFinite(n) ? decFormatter.format(n) : '–';
}

/** Compact axis label: 950 → "950", 1 240 → "1.2K", 2 500 000 → "2.5M". */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '–';
  const abs = Math.abs(n);
  const trim = (v: number) => (v % 1 === 0 ? String(v) : v.toFixed(1).replace(/\.0$/, ''));
  if (abs >= 1_000_000) return `${trim(n / 1_000_000)}M`;
  if (abs >= 1_000) return `${trim(n / 1_000)}K`;
  return trim(Math.round(n * 10) / 10);
}

export function greetingKey(hour: number): 'morning' | 'afternoon' | 'evening' {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

export function connectorTitle(c: Pick<Connector, 'type' | 'powerType' | 'maxPowerKw'>): string {
  return `${CONNECTOR_META[c.type].short ?? CONNECTOR_META[c.type].label} · ${formatPower(c.maxPowerKw)} ${POWER_TYPE_META[c.powerType].short ?? ''}`.trim();
}

export interface StationLookup {
  stationName: (id: string) => string | undefined;
  connectorLabel: (issue: Pick<IssueReport, 'stationId' | 'connectorId'>) => string | undefined;
}

export function buildStationLookup(stations: Station[] | undefined): StationLookup {
  const byId = new Map((stations ?? []).map((s) => [s.id, s]));
  return {
    stationName: (id) => byId.get(id)?.name,
    connectorLabel: ({ stationId, connectorId }) => {
      if (!connectorId) return undefined;
      const s = byId.get(stationId);
      const idx = s?.connectors.findIndex((c) => c.id === connectorId) ?? -1;
      if (!s || idx < 0) return undefined;
      return `#${idx + 1} ${connectorTitle(s.connectors[idx]!)}`;
    },
  };
}

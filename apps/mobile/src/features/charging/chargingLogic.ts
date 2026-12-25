import {
  fromMinor,
  MAX_RESERVE_MINUTES,
  REWARD_POINTS_PER_100,
  RESERVATION_FEE_PER_MINUTE_MINOR,
  type ChargingSession,
  type Connector,
  type CostBreakdown,
} from '@echargex/shared';

import { isApiError } from '@/api/errors';

/** Reservation hold options offered to the driver (minutes). */
export const RESERVE_OPTIONS = [5, 10, 15, MAX_RESERVE_MINUTES] as const;

/** Only connectors a driver can start on right now. */
export function availableConnectors(connectors: readonly Connector[]): Connector[] {
  return connectors.filter((c) => c.status === 'AVAILABLE').sort((a, b) => b.maxPowerKw - a.maxPowerKw);
}

export function reservationFeeMinor(minutes: number): number {
  const m = Math.min(MAX_RESERVE_MINUTES, Math.max(0, Math.round(minutes)));
  return m * RESERVATION_FEE_PER_MINUTE_MINOR;
}

export type SessionErrorKind = 'insufficientFunds' | 'connectorUnavailable' | 'auth' | 'network' | 'other';

export function sessionErrorKind(e: unknown): SessionErrorKind {
  if (!isApiError(e)) return 'other';
  if (e.code === 'INSUFFICIENT_FUNDS') return 'insufficientFunds';
  if (e.code === 'CONNECTOR_UNAVAILABLE' || e.code === 'CONFLICT') return 'connectorUnavailable';
  if (e.code === 'UNAUTHENTICATED') return 'auth';
  if (e.isNetworkError) return 'network';
  return 'other';
}

/** Ring progress 0..1: battery % gained when known, else energy against the vehicle's (or a 40 kWh) pack. */
export function sessionProgress(session: Pick<ChargingSession, 'energyKwh' | 'socGainedPct'>, batteryKwh?: number): number {
  if (typeof session.socGainedPct === 'number' && Number.isFinite(session.socGainedPct)) {
    return clamp01(session.socGainedPct / 100);
  }
  const pack = batteryKwh && batteryKwh > 0 ? batteryKwh : 40;
  return clamp01(session.energyKwh / pack);
}

/** Whole seconds between two instants (never negative). */
export function secondsBetween(fromIso: string | undefined, nowMs: number): number {
  if (!fromIso) return 0;
  const t = Date.parse(fromIso);
  return Number.isFinite(t) ? Math.max(0, Math.floor((nowMs - t) / 1000)) : 0;
}

/** "mm:ss" or "h:mm:ss". */
export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/**
 * Average power over the session so far (kW), 0 when unknown. Capped at the connector's rating
 * when given: a charger can never average more than its maximum, and the on-device demo backend
 * accelerates energy delivery, which would otherwise show impossible figures.
 */
export function averagePowerKw(energyKwh: number, durationMinutes: number, maxPowerKw?: number): number {
  if (durationMinutes <= 0 || energyKwh <= 0) return 0;
  const avg = (energyKwh * 60) / durationMinutes;
  const capped = maxPowerKw && maxPowerKw > 0 ? Math.min(avg, maxPowerKw) : avg;
  return Math.round(capped * 10) / 10;
}

export interface CostLine {
  key: keyof Omit<CostBreakdown, 'taxMinor' | 'totalMinor'>;
  amountMinor: number;
}

/** The non-zero cost components, in display order. */
export function costLines(cost: CostBreakdown): CostLine[] {
  const order: CostLine['key'][] = ['energyMinor', 'timeMinor', 'sessionFeeMinor', 'idleMinor', 'reservationFeeMinor'];
  return order.map((key) => ({ key, amountMinor: cost[key] })).filter((l) => l.amountMinor > 0);
}

/** Points earned for a paid amount (minor units): REWARD_POINTS_PER_100 per 100 major units. */
export function rewardPointsFor(totalMinor: number): number {
  return Math.floor(fromMinor(Math.max(0, totalMinor)) / 100) * REWARD_POINTS_PER_100;
}

export const isLiveSession = (s: Pick<ChargingSession, 'status'> | null | undefined): boolean =>
  s?.status === 'CHARGING' || s?.status === 'RESERVED';

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}

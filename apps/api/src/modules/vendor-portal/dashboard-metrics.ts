import { hashString, mulberry32, type DailyMetric } from '@echargex/shared';

export interface MetricConnector {
  maxPowerKw: number;
  pricePerKwh: number;
  isDc: boolean;
}

export interface WeeklyMetrics {
  sessionsLast7Days: DailyMetric[];
  energyKwhLast7Days: DailyMetric[];
  revenueLast7Days: DailyMetric[];
  utilizationPct: number;
}

const isoDate = (d: Date): string => d.toISOString().slice(0, 10);
const round = (v: number, n: number): number => Math.round(v * 10 ** n) / 10 ** n;

/**
 * Deterministic 7-day activity model used until charging-session telemetry (OCPI Sessions/CDRs)
 * is ingested. Same vendor + same connectors + same day ⇒ same numbers (stable charts, testable),
 * scaled by the vendor's real published connector mix (DC vs AC, power, tariff).
 */
export function synthesizeWeeklyMetrics(
  vendorId: string,
  connectors: MetricConnector[],
  today: Date = new Date(),
): WeeklyMetrics {
  const sessionsLast7Days: DailyMetric[] = [];
  const energyKwhLast7Days: DailyMetric[] = [];
  const revenueLast7Days: DailyMetric[] = [];
  let connectorHoursBusy = 0;

  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - offset));
    const date = isoDate(day);
    const rand = mulberry32(hashString(`${vendorId}:${date}`));
    const weekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
    let sessions = 0;
    let energy = 0;
    let revenue = 0;
    for (const c of connectors) {
      const base = c.isDc ? 3 + Math.min(c.maxPowerKw, 240) / 40 : 1.2 + Math.min(c.maxPowerKw, 22) / 11;
      const n = Math.max(0, Math.round(base * (0.6 + 0.8 * rand()) * (weekend ? 1.15 : 1)));
      const kwhPerSession = c.isDc ? 16 + 18 * rand() : 6 + 8 * rand();
      sessions += n;
      energy += n * kwhPerSession;
      revenue += n * kwhPerSession * c.pricePerKwh;
      connectorHoursBusy +=
        n * (c.isDc ? kwhPerSession / Math.max(c.maxPowerKw * 0.7, 1) : kwhPerSession / Math.max(c.maxPowerKw, 1));
    }
    sessionsLast7Days.push({ date, value: sessions });
    energyKwhLast7Days.push({ date, value: round(energy, 1) });
    revenueLast7Days.push({ date, value: round(revenue, 2) });
  }

  const capacityHours = connectors.length * 24 * 7;
  const utilizationPct = capacityHours ? Math.min(100, round((connectorHoursBusy / capacityHours) * 100, 1)) : 0;
  return { sessionsLast7Days, energyKwhLast7Days, revenueLast7Days, utilizationPct };
}

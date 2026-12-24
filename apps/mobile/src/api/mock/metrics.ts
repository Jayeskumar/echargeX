/**
 * Vendor dashboard metrics for the demo backend. Until real session data exists (v2.0), sessions,
 * energy and revenue are ESTIMATED from connector hardware, live occupancy and ratings (PRD FR-80).
 * Deterministic per (connector, day) so charts are stable between refreshes.
 */
import {
  DEFAULT_CURRENCY,
  hashString,
  mulberry32,
  type DailyMetric,
  type IssueReport,
  type Station,
  type Vendor,
  type VendorDashboard,
} from '@echargex/shared';

const DAY_MS = 86_400_000;

/** Local calendar date as YYYY-MM-DD. */
export function localDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function buildDashboard(vendor: Vendor, stations: Station[], issues: IssueReport[], now: Date): VendorDashboard {
  const connectors = stations.flatMap((s) => s.connectors);
  const published = stations.filter((s) => s.isPublished);
  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - (6 - i) * DAY_MS));
  const sessions: DailyMetric[] = [];
  const energy: DailyMetric[] = [];
  const revenue: DailyMetric[] = [];
  let busyHours = 0;

  days.forEach((day, dayIndex) => {
    const date = localDate(day);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    let daySessions = 0;
    let dayEnergy = 0;
    let dayRevenue = 0;
    for (const station of published) {
      const ratingFactor = station.rating.count > 0 ? 0.7 + station.rating.average / 10 : 1;
      for (const c of station.connectors) {
        // Faulty connectors earn nothing on the most recent days.
        if ((c.status === 'OUT_OF_SERVICE' || c.status === 'UNKNOWN') && dayIndex >= 5) continue;
        const rand = mulberry32(hashString(`${c.id}:${date}`));
        const dc = c.powerType === 'DC';
        const base = dc ? 3 + rand() * 6 : 0.6 + rand() * 2.2;
        const liveBoost = dayIndex === 6 && (c.status === 'OCCUPIED' || c.status === 'RESERVED') ? 1.25 : 1;
        const n = Math.max(0, Math.round(base * ratingFactor * liveBoost * (weekend ? 1.15 : 1)));
        const hoursPerSession = dc ? 0.45 + rand() * 0.3 : 2 + rand() * 1.5;
        const kwhPerSession = Math.min(dc ? 45 : 25, c.maxPowerKw * hoursPerSession * (dc ? 0.55 : 0.85));
        const kwh = n * kwhPerSession;
        daySessions += n;
        dayEnergy += kwh;
        dayRevenue += kwh * c.tariff.pricePerKwh + n * (c.tariff.sessionFee ?? 0);
        busyHours += Math.min(24, n * hoursPerSession);
      }
    }
    sessions.push({ date, value: daySessions });
    energy.push({ date, value: Math.round(dayEnergy * 10) / 10 });
    revenue.push({ date, value: Math.round(dayRevenue) });
  });

  const publishedConnectors = published.reduce((n, s) => n + s.connectors.length, 0);
  const utilizationPct = publishedConnectors > 0 ? Math.min(100, Math.round((busyHours / (publishedConnectors * 24 * 7)) * 1000) / 10) : 0;
  const currency = connectors[0]?.tariff.currency ?? DEFAULT_CURRENCY;
  const stationIds = new Set(stations.map((s) => s.id));

  return {
    vendorId: vendor.id,
    totals: {
      stations: stations.length,
      publishedStations: published.length,
      connectors: connectors.length,
      available: connectors.filter((c) => c.status === 'AVAILABLE').length,
      occupied: connectors.filter((c) => c.status === 'OCCUPIED' || c.status === 'RESERVED').length,
      outOfService: connectors.filter((c) => c.status === 'OUT_OF_SERVICE').length,
    },
    rating: { ...vendor.rating },
    utilizationPct,
    openIssues: issues.filter((i) => stationIds.has(i.stationId) && i.status !== 'RESOLVED').length,
    sessionsLast7Days: sessions,
    energyKwhLast7Days: energy,
    revenueLast7Days: revenue,
    currency,
  };
}

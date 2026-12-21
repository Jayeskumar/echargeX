import type { AvailabilitySummary, Connector, OpeningHours, Station } from './domain';

export function summarizeAvailability(connectors: Pick<Connector, 'status'>[]): AvailabilitySummary {
  let available = 0;
  let occupied = 0;
  let outOfService = 0;
  for (const c of connectors) {
    if (c.status === 'AVAILABLE') available++;
    else if (c.status === 'OCCUPIED' || c.status === 'RESERVED') occupied++;
    else if (c.status === 'OUT_OF_SERVICE') outOfService++;
  }
  const total = connectors.length;
  let status: AvailabilitySummary['status'] = 'UNKNOWN';
  if (total === 0) status = 'UNKNOWN';
  else if (available > 0) status = 'AVAILABLE';
  else if (occupied > 0) status = 'BUSY';
  else if (outOfService === total) status = 'OFFLINE';
  return { available, occupied, outOfService, total, status };
}

export function maxPowerKw(station: Pick<Station, 'connectors'>): number {
  return station.connectors.reduce((m, c) => Math.max(m, c.maxPowerKw), 0);
}

export function minPricePerKwh(station: Pick<Station, 'connectors'>): { price: number; currency: string } | null {
  let best: { price: number; currency: string } | null = null;
  for (const c of station.connectors) {
    if (!best || c.tariff.pricePerKwh < best.price) best = { price: c.tariff.pricePerKwh, currency: c.tariff.currency };
  }
  return best;
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * Whether a station is open at `at` (evaluated in the device's/server's local time;
 * stations are assumed to be in the same timezone as the evaluator for v1).
 */
export function isOpenAt(hours: OpeningHours, at: Date = new Date()): boolean {
  if (hours.twentyFourSeven) return true;
  const periods = hours.periods ?? [];
  const day = at.getDay();
  const minutes = at.getHours() * 60 + at.getMinutes();
  return periods.some((p) => {
    const open = toMinutes(p.open);
    const close = toMinutes(p.close);
    if (close > open) return p.weekday === day && minutes >= open && minutes < close;
    // Overnight period (e.g. 20:00 → 02:00)
    const prevDay = (day + 6) % 7;
    return (p.weekday === day && minutes >= open) || (p.weekday === prevDay && minutes < close);
  });
}

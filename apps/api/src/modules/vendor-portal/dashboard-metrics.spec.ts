import { synthesizeWeeklyMetrics } from './dashboard-metrics';

describe('synthesizeWeeklyMetrics', () => {
  const connectors = [
    { maxPowerKw: 60, pricePerKwh: 18, isDc: true },
    { maxPowerKw: 22, pricePerKwh: 12, isDc: false },
  ];
  const today = new Date('2026-12-21T12:00:00Z');

  it('is deterministic for the same vendor, connectors and day', () => {
    expect(synthesizeWeeklyMetrics('v1', connectors, today)).toEqual(synthesizeWeeklyMetrics('v1', connectors, today));
    expect(synthesizeWeeklyMetrics('v1', connectors, today)).not.toEqual(
      synthesizeWeeklyMetrics('v2', connectors, today),
    );
  });

  it('returns 7 consecutive days ending today with consistent energy/revenue', () => {
    const m = synthesizeWeeklyMetrics('v1', connectors, today);
    expect(m.sessionsLast7Days.map((d) => d.date)).toEqual([
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
    ]);
    m.sessionsLast7Days.forEach((d, i) => {
      if (d.value === 0) expect(m.energyKwhLast7Days[i]!.value).toBe(0);
      else expect(m.revenueLast7Days[i]!.value).toBeGreaterThan(m.energyKwhLast7Days[i]!.value * 11);
    });
    expect(m.utilizationPct).toBeGreaterThan(0);
    expect(m.utilizationPct).toBeLessThanOrEqual(100);
  });

  it('is all zeros without published connectors', () => {
    const m = synthesizeWeeklyMetrics('v1', [], today);
    expect(m.utilizationPct).toBe(0);
    expect(m.sessionsLast7Days.every((d) => d.value === 0)).toBe(true);
  });
});

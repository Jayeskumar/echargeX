import { MAX_RESERVE_MINUTES, RESERVATION_FEE_PER_MINUTE_MINOR, type Connector } from '@echargex/shared';

import { ApiError } from '@/api/errors';

import {
  availableConnectors,
  averagePowerKw,
  costLines,
  formatClock,
  isLiveSession,
  reservationFeeMinor,
  secondsBetween,
  sessionErrorKind,
  rewardPointsFor,
  sessionProgress,
} from './chargingLogic';

const connector = (over: Partial<Connector>): Connector => ({
  id: 'c',
  stationId: 's',
  evseId: 'IN*ECX*1',
  type: 'CCS2',
  powerType: 'DC',
  maxPowerKw: 60,
  status: 'AVAILABLE',
  tariff: { currency: 'INR', pricePerKwh: 18 },
  lastStatusAt: new Date().toISOString(),
  ...over,
});

describe('charging logic', () => {
  it('offers only AVAILABLE connectors, fastest first', () => {
    const list = [
      connector({ id: 'a', maxPowerKw: 22 }),
      connector({ id: 'b', status: 'OCCUPIED', maxPowerKw: 120 }),
      connector({ id: 'c', maxPowerKw: 60 }),
      connector({ id: 'd', status: 'OUT_OF_SERVICE' }),
    ];
    expect(availableConnectors(list).map((c) => c.id)).toEqual(['c', 'a']);
  });

  it('prices reservations per minute, capped at the max hold', () => {
    expect(reservationFeeMinor(10)).toBe(10 * RESERVATION_FEE_PER_MINUTE_MINOR);
    expect(reservationFeeMinor(999)).toBe(MAX_RESERVE_MINUTES * RESERVATION_FEE_PER_MINUTE_MINOR);
    expect(reservationFeeMinor(-5)).toBe(0);
  });

  it('maps API errors to the flows the UI handles', () => {
    expect(sessionErrorKind(new ApiError('INSUFFICIENT_FUNDS', 'low'))).toBe('insufficientFunds');
    expect(sessionErrorKind(new ApiError('CONNECTOR_UNAVAILABLE', 'taken'))).toBe('connectorUnavailable');
    expect(sessionErrorKind(new ApiError('NETWORK', 'offline'))).toBe('network');
    expect(sessionErrorKind(new Error('boom'))).toBe('other');
  });

  it('computes ring progress from SoC or energy', () => {
    expect(sessionProgress({ energyKwh: 10, socGainedPct: 25 })).toBe(0.25);
    expect(sessionProgress({ energyKwh: 20 }, 80)).toBe(0.25);
    expect(sessionProgress({ energyKwh: 100 })).toBe(1);
  });

  it('formats clocks and averages', () => {
    expect(formatClock(65)).toBe('01:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(averagePowerKw(10, 20)).toBe(30);
    expect(averagePowerKw(0, 0)).toBe(0);
    expect(averagePowerKw(10, 1, 60)).toBe(60);
    expect(averagePowerKw(10, 20, 60)).toBe(30);
    expect(secondsBetween(new Date(1_000).toISOString(), 61_000)).toBe(60);
    expect(secondsBetween(undefined, 1)).toBe(0);
  });

  it('lists only non-zero cost components', () => {
    const lines = costLines({ energyMinor: 500_00, timeMinor: 0, sessionFeeMinor: 20_00, idleMinor: 0, reservationFeeMinor: 0, taxMinor: 79_32, totalMinor: 520_00 });
    expect(lines.map((l) => l.key)).toEqual(['energyMinor', 'sessionFeeMinor']);
  });

  it('knows live states and reward points', () => {
    expect(isLiveSession({ status: 'CHARGING' })).toBe(true);
    expect(isLiveSession({ status: 'COMPLETED' })).toBe(false);
    expect(rewardPointsFor(450_00)).toBe(4);
  });
});

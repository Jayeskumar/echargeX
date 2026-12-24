import { makeStation } from '@/features/station/testFixtures';

import { stationsSignature, stationsToFeatureCollection } from './stationFeatures';

describe('stationsToFeatureCollection', () => {
  it('builds lean point features with availability and DC-fast flags', () => {
    const fc = stationsToFeatureCollection([makeStation({ id: 's1', maxPowerKw: 60 }), makeStation({ id: 's2', maxPowerKw: 7.4 })]);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.features).toHaveLength(2);
    expect(fc.features[0]).toEqual({
      type: 'Feature',
      id: 's1',
      geometry: { type: 'Point', coordinates: [77.6101, 12.9352] },
      properties: { id: 's1', availability: 'AVAILABLE', fast: true, power: 60, label: '60 kW' },
    });
    expect(fc.features[1]!.properties.fast).toBe(false);
    expect(fc.features[1]!.properties.label).toBe('7 kW');
  });

  it('signature changes only when rendered data changes', () => {
    const a = [makeStation({ id: 's1' })];
    const b = [makeStation({ id: 's1', name: 'Renamed' })];
    expect(stationsSignature(a)).toBe(stationsSignature(b));
    const c = [makeStation({ id: 's1', availability: { available: 0, occupied: 2, outOfService: 0, total: 2, status: 'BUSY' } })];
    expect(stationsSignature(c)).not.toBe(stationsSignature(a));
  });
});

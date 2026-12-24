import { evsePrefix, generateEvseIds } from './evse';

describe('EVSE ids', () => {
  it('uses the vendor OCPI party id or falls back to the platform party', () => {
    expect(evsePrefix('IN*VLT', 'IN')).toBe('IN*VLT');
    expect(evsePrefix(null, 'in')).toBe('IN*ECX');
    expect(evsePrefix('garbage', 'IN')).toBe('IN*ECX');
  });

  it('generates sequential ids skipping ones already taken', () => {
    const taken = new Set(['IN*VLT*E3F9A21B0*1']);
    expect(generateEvseIds('IN*VLT', '3f9a21b0-1111-4222-8333-444455556666', 2, taken)).toEqual([
      'IN*VLT*E3F9A21B0*2',
      'IN*VLT*E3F9A21B0*3',
    ]);
    expect(taken.size).toBe(3);
  });
});

import { formatDistance, formatPower, formatPricePerKwh, initials } from './format';

describe('format utils', () => {
  it('formats distances in km and metres', () => {
    expect(formatDistance(0.234)).toBe('230 m');
    expect(formatDistance(3.456)).toBe('3.5 km');
    expect(formatDistance(42.2)).toBe('42 km');
  });
  it('formats distances in miles', () => {
    expect(formatDistance(16.09344, 'mi')).toBe('10 mi');
  });
  it('formats power', () => {
    expect(formatPower(60)).toBe('60 kW');
    expect(formatPower(7.4)).toBe('7.4 kW');
    expect(formatPower(0)).toBe('–');
  });
  it('formats price', () => {
    expect(formatPricePerKwh(0)).toBe('Free');
    expect(formatPricePerKwh(null)).toBe('–');
  });
  it('builds initials', () => {
    expect(initials('Asha  Raman')).toBe('AR');
  });
});

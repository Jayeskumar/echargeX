import i18next from '@/i18n';
import { formatDistance, formatPower, formatPricePerKwh, formatRelativeTime, initials } from './format';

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

describe('formatRelativeTime', () => {
  afterEach(async () => {
    await i18next.changeLanguage('en');
  });

  it('follows the UI language', async () => {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60_000).toISOString();
    await i18next.changeLanguage('en');
    expect(formatRelativeTime(fiveMinutesAgo)).toBe('5 minutes ago');
    await i18next.changeLanguage('hi');
    expect(formatRelativeTime(fiveMinutesAgo)).toBe('5 मिनट पहले');
  });

  it('returns an empty string for invalid dates', () => {
    expect(formatRelativeTime('not a date')).toBe('');
  });
});

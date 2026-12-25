import { MAX_TOP_UP_MINOR, MIN_TOP_UP_MINOR } from '@echargex/shared';

import { formatMoneyMinor, formatSignedMoneyMinor, parseMajorToMinor, rewardPointsValueMinor, validateTopUpMinor } from './money';
import { initialTopUpSelection } from './TopUpSheet';

describe('wallet money helpers', () => {
  it('formats minor units as rupees', () => {
    expect(formatMoneyMinor(500_00)).toBe('₹500');
    expect(formatMoneyMinor(1234_50)).toMatch(/^₹1,234\.50$/);
    expect(formatMoneyMinor(Number.NaN)).toBe('–');
  });

  it('signs ledger amounts', () => {
    expect(formatSignedMoneyMinor(500_00)).toBe('+₹500');
    expect(formatSignedMoneyMinor(-120_00)).toMatch(/^[-−]₹120$/);
  });

  it('parses typed amounts into minor units', () => {
    expect(parseMajorToMinor('1,500')).toBe(1500_00);
    expect(parseMajorToMinor('250.5')).toBe(250_50);
    expect(parseMajorToMinor('₹ 99')).toBe(99_00);
    expect(parseMajorToMinor('abc')).toBeNull();
    expect(parseMajorToMinor('1.234')).toBeNull();
  });

  it('enforces top-up limits', () => {
    expect(validateTopUpMinor(null)).toBe('invalid');
    expect(validateTopUpMinor(MIN_TOP_UP_MINOR - 1)).toBe('tooLow');
    expect(validateTopUpMinor(MAX_TOP_UP_MINOR + 1)).toBe('tooHigh');
    expect(validateTopUpMinor(500_00)).toBeNull();
  });

  it('values reward points at 0.10 each', () => {
    expect(rewardPointsValueMinor(25)).toBe(250);
    expect(rewardPointsValueMinor(-3)).toBe(0);
  });

  it('pre-selects the smallest preset that covers a shortfall', () => {
    expect(initialTopUpSelection()).toEqual({ preset: 500_00, custom: '' });
    expect(initialTopUpSelection(150_00)).toEqual({ preset: 200_00, custom: '' });
    expect(initialTopUpSelection(1200_00)).toEqual({ preset: 2000_00, custom: '' });
    expect(initialTopUpSelection(5000_00)).toEqual({ preset: null, custom: '5000' });
  });
});

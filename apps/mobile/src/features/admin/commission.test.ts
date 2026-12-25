import { currentCommission, overrideToText, validateOverride } from './commission';

describe('commission override validation', () => {
  it('treats empty as "use plan rate"', () => {
    expect(validateOverride('')).toEqual({ ok: true, value: null });
    expect(validateOverride('   ')).toEqual({ ok: true, value: null });
  });

  it('accepts 0–50 with up to 2 decimals (and a trailing %)', () => {
    expect(validateOverride('0')).toEqual({ ok: true, value: 0 });
    expect(validateOverride('6.25')).toEqual({ ok: true, value: 6.25 });
    expect(validateOverride('50%')).toEqual({ ok: true, value: 50 });
  });

  it('rejects out-of-range, malformed and over-precise input', () => {
    expect(validateOverride('50.01')).toEqual({ ok: false, error: 'range' });
    expect(validateOverride('-1')).toEqual({ ok: false, error: 'number' });
    expect(validateOverride('abc')).toEqual({ ok: false, error: 'number' });
    expect(validateOverride('6.125')).toEqual({ ok: false, error: 'decimals' });
  });

  it('reads the current terms from a vendor', () => {
    expect(currentCommission({})).toEqual({ plan: 'STARTER', override: null });
    expect(currentCommission({ commissionPlan: 'GROWTH', commissionRateOverridePct: 4.5 })).toEqual({ plan: 'GROWTH', override: 4.5 });
    expect(overrideToText(null)).toBe('');
    expect(overrideToText(4.5)).toBe('4.5');
  });
});

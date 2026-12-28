import { devanagariTextAdjustments } from './script';

describe('devanagariTextAdjustments', () => {
  it('removes letter spacing and opens up tight line heights', () => {
    expect(devanagariTextAdjustments({ fontSize: 11, lineHeight: 14, letterSpacing: 0.9 })).toEqual({ letterSpacing: 0, lineHeight: 15 });
    expect(devanagariTextAdjustments({ fontSize: 26, lineHeight: 32, letterSpacing: -0.3 })).toEqual({ letterSpacing: 0, lineHeight: 34 });
  });

  it('leaves comfortable styles alone', () => {
    expect(devanagariTextAdjustments({ fontSize: 15, lineHeight: 22 })).toBeNull();
    expect(devanagariTextAdjustments({ fontSize: 15, lineHeight: 22, letterSpacing: 0 })).toBeNull();
  });
});

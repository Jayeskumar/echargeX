import { hashPassword, PASSWORD_POLICY, safeEqualHex, sha256Hex, verifyPassword } from './password';

describe('password utilities', () => {
  it.each([
    ['Demo@1234', true],
    ['abcdefg1', true],
    ['abcdefgh', false],
    ['12345678', false],
    ['a1', false],
    ['a1'.repeat(65), false],
  ])('policy(%s) = %s', (pw, ok) => expect(PASSWORD_POLICY.test(pw)).toBe(ok));

  it('hashes with argon2id and verifies', async () => {
    const hash = await hashPassword('Demo@1234');
    expect(hash).toMatch(/^\$argon2id\$/);
    await expect(verifyPassword(hash, 'Demo@1234')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'demo@1234')).resolves.toBe(false);
    await expect(verifyPassword('!disabled', 'anything')).resolves.toBe(false);
  });

  it('compares digests in constant time', () => {
    expect(safeEqualHex(sha256Hex('a'), sha256Hex('a'))).toBe(true);
    expect(safeEqualHex(sha256Hex('a'), sha256Hex('b'))).toBe(false);
    expect(safeEqualHex('ab', 'abcd')).toBe(false);
  });
});

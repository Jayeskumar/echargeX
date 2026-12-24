import { generateApiKeySecret } from './api-keys.service';

describe('generateApiKeySecret', () => {
  it('produces unique ecx_live_ keys with 40 base62 characters', () => {
    const keys = new Set(Array.from({ length: 200 }, generateApiKeySecret));
    expect(keys.size).toBe(200);
    for (const k of keys) expect(k).toMatch(/^ecx_live_[A-Za-z0-9]{40}$/);
  });
});

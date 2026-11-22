import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('ad consent', () => {
  it('asks nothing while Google ads are off', async () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', '');
    const c = await import('./consent');
    expect(c.consentNeeded()).toBe(false);
    expect(c.adsAllowed()).toBe(false);
  });

  it('never loads Google ads until the player says yes', async () => {
    vi.stubEnv('VITE_ADSENSE_CLIENT', 'ca-pub-1234567890123456');
    const c = await import('./consent');
    const ads = await import('./ads');
    expect(c.consentNeeded()).toBe(true);
    expect(c.getConsent()).toBeNull();
    expect(await ads.showRewardedAd()).toBe('unavailable'); // falls back to Blokdle's own ad
    c.setConsent('denied');
    expect(c.adsAllowed()).toBe(false);
    expect(await ads.showRewardedAd()).toBe('unavailable');
    c.setConsent('granted');
    expect(c.adsAllowed()).toBe(true);
  });
});

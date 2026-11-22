import { networkAdsConfigured } from './ads';
import { store } from './storage';

/**
 * Cookie consent for Google ads. Blokdle itself sets no cookies, so the
 * question is only asked when Google ads are switched on for the site.
 * Until a player says yes, Google's ad script is never loaded.
 */
export type Consent = 'granted' | 'denied';

const KEY = 'ad-consent';

export const consentNeeded = () => networkAdsConfigured();

export function getConsent(): Consent | null {
  const c = store.get<{ choice: Consent }>(KEY);
  return c?.choice === 'granted' || c?.choice === 'denied' ? c.choice : null;
}

export function setConsent(choice: Consent) {
  store.set(KEY, { choice, at: Date.now() });
}

/** May Google's ad script be loaded right now? */
export const adsAllowed = () => consentNeeded() && getConsent() === 'granted';

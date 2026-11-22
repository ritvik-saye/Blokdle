/**
 * Rewarded ads for hints.
 *
 * Uses Google AdSense's H5 Games Ads (the Ad Placement API, `adBreak` with
 * type 'reward'). Configure in `.env`:
 *   VITE_ADSENSE_CLIENT  ca-pub-XXXXXXXXXXXXXXXX   (your AdSense publisher id)
 *   VITE_ADSENSE_TEST    on                        (optional: Google's test ads)
 *
 * When no network ad can be shown (not configured, blocked, or no ad to fill)
 * the game shows its own short "house ad" for Blokdle Unlimited instead, so a
 * hint always costs an ad. See docs/ADS.md.
 */

import { adsAllowed } from './consent';

type BreakStatus = 'viewed' | 'dismissed' | 'notReady' | 'timeout' | 'error' | 'noAdPreloaded' | 'frequencyCapped' | 'ignored' | 'other';

interface Placement {
  type: 'reward';
  name: string;
  beforeAd?: () => void;
  afterAd?: () => void;
  beforeReward: (showAdFn: () => void) => void;
  adDismissed: () => void;
  adViewed: () => void;
  adBreakDone: (info: { breakStatus: BreakStatus }) => void;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
    adBreak?: (o: Placement) => void;
    adConfig?: (o: Record<string, unknown>) => void;
  }
}

const CLIENT: string | undefined = import.meta.env.VITE_ADSENSE_CLIENT;
const TEST = import.meta.env.VITE_ADSENSE_TEST === 'on';

export const networkAdsConfigured = () => Boolean(CLIENT && /^ca-pub-\d{10,20}$/.test(CLIENT));

let loaded = false;

/** Load the AdSense script once (call early so a rewarded ad can preload). */
export function loadAds() {
  // Only after the player agreed to Google's cookies (see consent.ts).
  if (loaded || !adsAllowed() || typeof document === 'undefined') return;
  loaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`;
  s.crossOrigin = 'anonymous';
  if (TEST) s.dataset.adbreakTest = 'on';
  document.head.appendChild(s);
  window.adsbygoogle = window.adsbygoogle || [];
  const push = (o: unknown) => void window.adsbygoogle!.push(o);
  window.adBreak = push as Window['adBreak'];
  window.adConfig = push as Window['adConfig'];
  push({ preloadAdBreaks: 'on', sound: 'on' });
}

export type AdResult = 'viewed' | 'dismissed' | 'unavailable';

/**
 * Try to show a rewarded network ad. Resolves 'viewed' when the player watched
 * it (grant the hint), 'dismissed' when they skipped it, and 'unavailable'
 * when there was no ad to show.
 */
export function showRewardedAd(hooks: { onStart?: () => void; onEnd?: () => void } = {}): Promise<AdResult> {
  if (!adsAllowed()) return Promise.resolve('unavailable');
  loadAds();
  if (!window.adBreak) return Promise.resolve('unavailable');
  return new Promise((resolve) => {
    let done = false;
    let started = false;
    const finish = (r: AdResult) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(r);
    };
    // If the ad library never answers (blocked, offline), don't leave the player waiting.
    const timer = window.setTimeout(() => {
      if (!started) finish('unavailable');
    }, 6000);
    try {
      window.adBreak!({
        type: 'reward',
        name: 'hint',
        beforeAd: () => {
          started = true;
          hooks.onStart?.();
        },
        afterAd: () => hooks.onEnd?.(),
        // The player already asked for the ad by tapping Hint, so show it straight away.
        beforeReward: (showAdFn) => showAdFn(),
        adViewed: () => finish('viewed'),
        adDismissed: () => finish('dismissed'),
        adBreakDone: (info) =>
          finish(info.breakStatus === 'viewed' ? 'viewed' : info.breakStatus === 'dismissed' ? 'dismissed' : 'unavailable'),
      });
    } catch {
      finish('unavailable');
    }
  });
}

/** How long the house ad runs before the hint can be claimed. */
export const HOUSE_AD_SECONDS = 5;

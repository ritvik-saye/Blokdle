/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STRIPE_LINK_LIFETIME?: string;
  readonly VITE_STRIPE_LINK_LIFETIME_HARD?: string;
  /** AdSense publisher id (ca-pub-…) for rewarded hint ads. */
  readonly VITE_ADSENSE_CLIENT?: string;
  readonly VITE_ADSENSE_TEST?: string;
  readonly VITE_ENTITLEMENT_ENDPOINT?: string;
  /** Optional: where the community stats API lives (default /api/community). */
  readonly VITE_COMMUNITY_API?: string;
  /** TensorPass site key (tpk_…) that switches the AI coach on (see docs/COACH.md). */
  readonly VITE_TENSORPASS_SITE_KEY?: string;
}

/** Defines <aiconnect-chat>. The package ships no types. */
declare module '@tensorpass/aiconnect-elements/aiconnect-elements.js';

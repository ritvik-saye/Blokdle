/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STRIPE_LINK_MONTHLY?: string;
  readonly VITE_STRIPE_LINK_LIFETIME?: string;
  readonly VITE_ENTITLEMENT_ENDPOINT?: string;
  /** Optional: where the community stats API lives (default /api/community). */
  readonly VITE_COMMUNITY_API?: string;
}

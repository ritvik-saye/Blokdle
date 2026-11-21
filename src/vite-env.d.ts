/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_STRIPE_LINK_MONTHLY?: string;
  readonly VITE_STRIPE_LINK_LIFETIME?: string;
  readonly VITE_ENTITLEMENT_ENDPOINT?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

import type { Tier } from '../engine/types';
import { store } from './storage';

/**
 * Unlimited is paid, two one-time lifetime plans:
 *   standard  $9   Unlimited at Steady and Tricky
 *   hard      $16  Unlimited at Steady, Tricky and Hard
 *
 * Checkout is handled by Stripe Payment Links (Stripe hosts the payment page).
 * Configure in `.env`:
 *   VITE_STRIPE_LINK_LIFETIME       https://buy.stripe.com/...   ($9 one-time)
 *   VITE_STRIPE_LINK_LIFETIME_HARD  https://buy.stripe.com/...   ($16 one-time)
 *   VITE_ENTITLEMENT_ENDPOINT       https://your-site/api/verify-checkout   (recommended)
 *
 * In each Payment Link, set the after-payment redirect to
 *   https://your-site/?checkout=success&plan=standard&session_id={CHECKOUT_SESSION_ID}
 * (plan=hard for the $16 link).
 *
 * With VITE_ENTITLEMENT_ENDPOINT set, the session is verified server-side with
 * your Stripe secret key before anything unlocks. Without it the app trusts the
 * redirect, which anyone could fake: fine for a soft launch, not for real
 * revenue. See docs/PAYMENTS.md.
 */

export type Plan = 'standard' | 'hard';

export interface Entitlement {
  plan: Plan;
  sessionId: string | null;
  verified: boolean;
  checkedAt: number;
}

export const PRICES: Record<Plan, { label: string; price: string; period: string; blurb: string }> = {
  standard: { label: 'Unlimited', price: '$9', period: 'once, forever', blurb: 'Steady and Tricky boards' },
  hard: { label: 'Unlimited + Hard', price: '$16', period: 'once, forever', blurb: 'Every level, including Hard' },
};

/** The Unlimited level that needs the bigger plan. */
export const HARD_TIER: Tier = 'fiendish';

const KEY = 'entitlement';

const env = import.meta.env;
const LINKS: Record<Plan, string | undefined> = {
  standard: env.VITE_STRIPE_LINK_LIFETIME,
  hard: env.VITE_STRIPE_LINK_LIFETIME_HARD,
};
const ENDPOINT: string | undefined = env.VITE_ENTITLEMENT_ENDPOINT;

export const paymentsConfigured = (plan: Plan) => Boolean(LINKS[plan]);

export function currentEntitlement(): Entitlement | null {
  const e = store.get<Entitlement & { plan: string }>(KEY);
  if (!e) return null;
  // Older purchases (before the two lifetime plans) count as the standard plan.
  return e.plan === 'hard' ? e : { ...e, plan: 'standard' };
}

/** Can this browser play Unlimited at all? */
export const hasUnlimited = () => currentEntitlement() !== null;

/** Can this browser play Unlimited at this level? */
export function canPlayTier(tier: Tier): boolean {
  const e = currentEntitlement();
  if (!e) return false;
  return tier !== HARD_TIER || e.plan === 'hard';
}

/** Send the player to Stripe's hosted checkout for a plan. */
export function startCheckout(plan: Plan) {
  const link = LINKS[plan];
  if (!link) throw new Error('Payments are not configured');
  const url = new URL(link);
  // Lets the redirect name the plan even if the success URL is shared by both links.
  url.searchParams.set('client_reference_id', `blokdle-${plan}`);
  window.location.href = url.toString();
}

interface VerifyResponse {
  active: boolean;
  plan: Plan;
}

async function verify(sessionId: string): Promise<VerifyResponse | null> {
  if (!ENDPOINT) return null;
  const res = await fetch(`${ENDPOINT}?session_id=${encodeURIComponent(sessionId)}`);
  if (!res.ok) throw new Error(`verify failed: ${res.status}`);
  return (await res.json()) as VerifyResponse;
}

/**
 * Call once on load. Handles the return from Stripe. Returns the plan just
 * unlocked, if any, so the UI can say thanks.
 */
export async function handleCheckoutReturn(): Promise<Plan | null> {
  const params = new URLSearchParams(window.location.search);
  if (params.get('checkout') !== 'success') return null;
  const plan: Plan = params.get('plan') === 'hard' ? 'hard' : 'standard';
  const sessionId = params.get('session_id');
  // Clean the URL so a refresh or a shared link doesn't replay the unlock.
  params.delete('checkout');
  params.delete('plan');
  params.delete('session_id');
  const rest = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : '') + window.location.hash);

  if (ENDPOINT) {
    if (!sessionId) return null;
    const v = await verify(sessionId).catch(() => null);
    if (!v?.active) return null;
    grant({ plan: best(v.plan), sessionId, verified: true });
    return v.plan;
  }
  grant({ plan: best(plan), sessionId, verified: false });
  return plan;
}

/** Never downgrade: buying the $9 plan after the $16 one keeps Hard. */
const best = (plan: Plan): Plan => (currentEntitlement()?.plan === 'hard' ? 'hard' : plan);

function grant(e: Omit<Entitlement, 'checkedAt'>) {
  store.set<Entitlement>(KEY, { ...e, checkedAt: Date.now() });
}

/** Local development only: unlock without paying, to test the flow. */
export function devUnlock(plan: Plan) {
  if (!import.meta.env.DEV) return;
  grant({ plan: best(plan), sessionId: null, verified: false });
}

export function devLock() {
  if (!import.meta.env.DEV) return;
  store.remove(KEY);
}

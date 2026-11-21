import { store } from './storage';

/**
 * Unlimited is a paid mode: $2 / month or $10 lifetime.
 *
 * Checkout is handled by Stripe Payment Links (Stripe hosts the payment page).
 * Configure in `.env`:
 *   VITE_STRIPE_LINK_MONTHLY   https://buy.stripe.com/...   ($2 / month subscription)
 *   VITE_STRIPE_LINK_LIFETIME  https://buy.stripe.com/...   ($10 one-time)
 *   VITE_ENTITLEMENT_ENDPOINT  https://your-site/api/verify-checkout   (recommended)
 *
 * In each Payment Link, set the after-payment redirect to
 *   https://your-site/?checkout=success&plan=monthly&session_id={CHECKOUT_SESSION_ID}
 * (plan=lifetime for the lifetime link).
 *
 * With VITE_ENTITLEMENT_ENDPOINT set, the session is verified server-side with
 * your Stripe secret key before Unlimited unlocks, and monthly plans are
 * re-checked daily so cancellations take effect. Without it the app trusts the
 * redirect, which anyone could fake: fine for a soft launch, not for real
 * revenue. See docs/PAYMENTS.md.
 */

export type Plan = 'monthly' | 'lifetime';

export interface Entitlement {
  plan: Plan;
  /** ms epoch; null for lifetime */
  expiresAt: number | null;
  sessionId: string | null;
  verified: boolean;
  checkedAt: number;
}

export const PRICES: Record<Plan, { label: string; price: string; period: string }> = {
  monthly: { label: 'Monthly', price: '$2', period: 'per month' },
  lifetime: { label: 'Lifetime', price: '$10', period: 'once, forever' },
};

const KEY = 'entitlement';
const DAY = 86_400_000;

const env = import.meta.env;
const LINKS: Record<Plan, string | undefined> = {
  monthly: env.VITE_STRIPE_LINK_MONTHLY,
  lifetime: env.VITE_STRIPE_LINK_LIFETIME,
};
const ENDPOINT: string | undefined = env.VITE_ENTITLEMENT_ENDPOINT;

export const paymentsConfigured = () => Boolean(LINKS.monthly && LINKS.lifetime);

export function currentEntitlement(): Entitlement | null {
  const e = store.get<Entitlement>(KEY);
  if (!e) return null;
  if (e.expiresAt !== null && e.expiresAt < Date.now()) return null;
  return e;
}

export const hasUnlimited = () => currentEntitlement() !== null;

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
  expiresAt: number | null;
}

async function verify(sessionId: string): Promise<VerifyResponse | null> {
  if (!ENDPOINT) return null;
  const res = await fetch(`${ENDPOINT}?session_id=${encodeURIComponent(sessionId)}`);
  if (!res.ok) throw new Error(`verify failed: ${res.status}`);
  return (await res.json()) as VerifyResponse;
}

/**
 * Call once on load. Handles the return from Stripe and refreshes monthly
 * plans. Returns the plan just unlocked, if any, so the UI can say thanks.
 */
export async function handleCheckoutReturn(): Promise<Plan | null> {
  const params = new URLSearchParams(window.location.search);
  if (params.get('checkout') === 'success') {
    const plan = (params.get('plan') === 'lifetime' ? 'lifetime' : 'monthly') as Plan;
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
      grant({ plan: v.plan, expiresAt: v.expiresAt, sessionId, verified: true });
      return v.plan;
    }
    grant({ plan, expiresAt: plan === 'monthly' ? Date.now() + 31 * DAY : null, sessionId, verified: false });
    return plan;
  }

  // Re-check verified monthly plans once a day so cancellations take effect.
  const e = store.get<Entitlement>(KEY);
  if (e?.verified && e.plan === 'monthly' && e.sessionId && Date.now() - e.checkedAt > DAY) {
    const v = await verify(e.sessionId).catch(() => null);
    if (v) grant({ plan: v.plan, expiresAt: v.active ? v.expiresAt : Date.now() - 1, sessionId: e.sessionId, verified: true });
  }
  return null;
}

function grant(e: Omit<Entitlement, 'checkedAt'>) {
  store.set<Entitlement>(KEY, { ...e, checkedAt: Date.now() });
}

/** Local development only: unlock without paying, to test the flow. */
export function devUnlock(plan: Plan) {
  if (!import.meta.env.DEV) return;
  grant({ plan, expiresAt: plan === 'monthly' ? Date.now() + 31 * DAY : null, sessionId: null, verified: false });
}

export function devLock() {
  if (!import.meta.env.DEV) return;
  store.remove(KEY);
}

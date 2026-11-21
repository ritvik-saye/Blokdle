/**
 * Example serverless endpoint: GET /api/verify-checkout?session_id=cs_...
 * Verifies a Stripe Checkout session with your SECRET key (never put that key
 * in the front end) and tells the app whether Unlimited should be unlocked.
 *
 * Works as-is on Vercel (save as api/verify-checkout.ts) or any platform with
 * Web-standard Request/Response handlers. Set STRIPE_SECRET_KEY in the host's
 * environment variables, and VITE_ENTITLEMENT_ENDPOINT in the app's .env.
 */
export default async function handler(req: Request): Promise<Response> {
  const sessionId = new URL(req.url).searchParams.get('session_id');
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
  if (!sessionId?.startsWith('cs_')) return new Response(JSON.stringify({ active: false }), { status: 400, headers });

  const res = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=subscription`,
    { headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } },
  );
  if (!res.ok) return new Response(JSON.stringify({ active: false }), { status: 404, headers });
  const s = await res.json();

  if (s.mode === 'payment') {
    // $10 lifetime: paid once, never expires.
    return new Response(JSON.stringify({ active: s.payment_status === 'paid', plan: 'lifetime', expiresAt: null }), { headers });
  }
  // $2 monthly: active while the subscription is active.
  const sub = s.subscription;
  const active = sub && (sub.status === 'active' || sub.status === 'trialing');
  return new Response(
    JSON.stringify({ active: Boolean(active), plan: 'monthly', expiresAt: sub ? sub.current_period_end * 1000 : null }),
    { headers },
  );
}

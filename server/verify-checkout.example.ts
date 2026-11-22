/**
 * Example serverless endpoint: GET /api/verify-checkout?session_id=cs_...
 * Verifies a Stripe Checkout session with your SECRET key (never put that key
 * in the front end) and tells the app which Unlimited plan to unlock.
 *
 * Works as-is on Vercel (save as api/verify-checkout.ts) or any platform with
 * Web-standard Request/Response handlers. Set in the host's environment:
 *   STRIPE_SECRET_KEY   sk_live_... (or sk_test_...)
 *   STRIPE_PRICE_HARD   price id of the $16 "Unlimited + Hard" product
 * and VITE_ENTITLEMENT_ENDPOINT in the app's environment.
 */
export default async function handler(req: Request): Promise<Response> {
  const sessionId = new URL(req.url).searchParams.get('session_id');
  const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*' };
  if (!sessionId?.startsWith('cs_')) return new Response(JSON.stringify({ active: false }), { status: 400, headers });

  const res = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}?expand[]=line_items`,
    { headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` } },
  );
  if (!res.ok) return new Response(JSON.stringify({ active: false }), { status: 404, headers });
  const s = await res.json();

  // Both plans are one-time payments that never expire.
  const prices: string[] = (s.line_items?.data ?? []).map((li: { price?: { id?: string } }) => li.price?.id ?? '');
  const plan = prices.includes(process.env.STRIPE_PRICE_HARD ?? '-') ? 'hard' : 'standard';
  return new Response(JSON.stringify({ active: s.payment_status === 'paid', plan }), { headers });
}

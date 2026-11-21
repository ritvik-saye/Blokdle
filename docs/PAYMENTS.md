# Unlimited paywall: setup

Unlimited costs **$2 / month** or **$10 lifetime**. Daily and Hard stay free.
Payments go through **Stripe Payment Links**: Stripe hosts the checkout page.

## 1. Create two Payment Links in Stripe
1. Create a Stripe account at stripe.com (use **Test mode** first).
2. Products → add **Blokdle Unlimited – Monthly**, recurring price **$2 / month**.
3. Products → add **Blokdle Unlimited – Lifetime**, one-time price **$10**.
4. For each product: **Create payment link**, then under *After payment* choose
   *Don't show confirmation page → Redirect to your website* and use:
   - Monthly: `https://YOUR-SITE/?checkout=success&plan=monthly&session_id={CHECKOUT_SESSION_ID}`
   - Lifetime: `https://YOUR-SITE/?checkout=success&plan=lifetime&session_id={CHECKOUT_SESSION_ID}`

## 2. Configure the app
Copy `.env.example` to `.env` and paste the two links:
```
VITE_STRIPE_LINK_MONTHLY=https://buy.stripe.com/...
VITE_STRIPE_LINK_LIFETIME=https://buy.stripe.com/...
```
Rebuild/redeploy. The paywall's "Continue to payment" button now works.

## 3. Strongly recommended: verify payments on a server
Without a server check, the app trusts the redirect from Stripe, so a
knowledgeable person could unlock Unlimited by typing the success URL by hand.
To close that gap:
1. Deploy `server/verify-checkout.example.ts` as a serverless function
   (on Vercel: copy it to `api/verify-checkout.ts`).
2. Set `STRIPE_SECRET_KEY` (from Stripe → Developers → API keys) in the host's
   environment variables. **Never** put the secret key in `.env` for the front end.
3. Set `VITE_ENTITLEMENT_ENDPOINT=https://YOUR-SITE/api/verify-checkout` in `.env`.

With the endpoint set, Unlimited only unlocks after Stripe confirms payment,
and monthly plans are re-checked daily so cancellations take effect.

## Limits of this setup
- Purchases are remembered **per browser** (local storage). A player who
  switches device or clears site data would need to buy again, or you add
  accounts later. The `billing.ts` module is the single place to change for that.
- In local development (`npm run dev`) the paywall shows a dashed
  "Dev only: simulate a purchase" button for testing. It is not in production builds.

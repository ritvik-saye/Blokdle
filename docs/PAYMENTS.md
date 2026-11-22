# Unlimited paywall: setup

Unlimited is a **one-time** purchase, two plans:
- **$9 Unlimited**: Steady and Tricky boards.
- **$16 Unlimited + Hard**: also the Hard level (the 269 hardest boards).

Daily and Hard stay free. Payments go through **Stripe Payment Links**: Stripe
hosts the checkout page.

## 1. Create two Payment Links in Stripe
1. Create a Stripe account at stripe.com (use **Test mode** first).
2. Products → add **Blokdle Unlimited**, one-time price **$9**.
3. Products → add **Blokdle Unlimited + Hard**, one-time price **$16**.
4. For each product: **Create payment link**, then under *After payment* choose
   *Don't show confirmation page → Redirect to your website* and use:
   - $9: `https://YOUR-SITE/?checkout=success&plan=standard&session_id={CHECKOUT_SESSION_ID}`
   - $16: `https://YOUR-SITE/?checkout=success&plan=hard&session_id={CHECKOUT_SESSION_ID}`

## 2. Configure the app
In Vercel → Settings → Environment Variables (or `.env` locally):
```
VITE_STRIPE_LINK_LIFETIME=https://buy.stripe.com/...        ($9 link)
VITE_STRIPE_LINK_LIFETIME_HARD=https://buy.stripe.com/...   ($16 link)
```
Redeploy. The paywall's "Continue to payment" button now works.

## 3. Strongly recommended: verify payments on a server
Without a server check, the app trusts the redirect from Stripe, so a
knowledgeable person could unlock Unlimited by typing the success URL by hand.
To close that gap:
1. Deploy `server/verify-checkout.example.ts` as a serverless function
   (on Vercel: copy it to `api/verify-checkout.ts`).
2. Set `STRIPE_SECRET_KEY` (from Stripe → Developers → API keys) and
   `STRIPE_PRICE_HARD` (the price id of the $16 product, `price_...`) in the
   host's environment variables. **Never** put the secret key in the front end.
3. Set `VITE_ENTITLEMENT_ENDPOINT=https://YOUR-SITE/api/verify-checkout`.

With the endpoint set, Unlimited only unlocks after Stripe confirms payment.

## Limits of this setup
- Purchases are remembered **per browser** (local storage). A player who
  switches device or clears site data would need to buy again, or you add
  accounts later. The `billing.ts` module is the single place to change for that.
- Someone who bought the $9 plan and later wants Hard pays the full $16.
  A $7 upgrade link is possible later.
- In local development (`npm run dev`) the paywall shows a dashed
  "Dev only: simulate buying" button for testing. It is not in production builds.

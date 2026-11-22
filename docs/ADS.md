# Hints cost an ad: setup

Every hint on the Daily, Hard and Unlimited boards costs one short ad
(the 5×5 practice board's hint stays free). The game clock pauses while the ad
is on screen.

## How it works
1. The player taps **Hint**.
2. If Google ads are set up, a **rewarded ad** plays (Google AdSense *H5 Games
   Ads*, the Ad Placement API). Watching it to the end pins a block; skipping it
   gives nothing.
3. If no Google ad can be shown (not set up yet, an ad blocker, or no ad
   available right now), Blokdle shows its **own 5-second ad** for Unlimited
   instead, then the hint can be claimed. So a hint always costs an ad.

## Turn on Google ads (real revenue)
1. Sign up at adsense.google.com with your site (blokdle-phi.vercel.app or your
   own domain) and wait for approval.
2. In AdSense, apply for **H5 Games Ads** (the Ad Placement API for web games).
3. In Vercel → your project → Settings → Environment Variables add:
   - `VITE_ADSENSE_CLIENT` = your publisher id, like `ca-pub-1234567890123456`
   - optional while testing: `VITE_ADSENSE_TEST` = `on` (Google's test ads)
4. Redeploy. Remove `VITE_ADSENSE_TEST` once it works.
5. AdSense needs an `ads.txt` on your site: create `public/ads.txt` with the
   line AdSense gives you, then push.

Until step 3 is done, every hint shows Blokdle's own ad.

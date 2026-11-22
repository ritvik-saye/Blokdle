# Community stats: setup

After a level is solved, the result panel shows how you compare with
everyone who completed the same level:

> **Better than 72% of players**
> Average **27.4** moves · 1,284 players finished

- **Daily / Hard:** compared with everyone who played that day's board.
- **Unlimited:** compared with everyone who played the same board.
- "Better than" means fewer moves; with equal moves, the faster time wins.
- Only a player's first solve of a level counts.

## How it works
The Vercel function `api/community.ts` stores results in an Upstash Redis
database. Each finished game sends only: the level, a random device id,
moves, time and hints used. Nobody can read individual results; the function
only returns totals.

## Turn it on (one-time, about 2 minutes, free)
1. Open your project on vercel.com.
2. Go to the **Storage** tab → **Create Database** (or *Browse Marketplace*) →
   choose **Upstash for Redis** → pick the free plan → create it.
3. When asked, **connect it to this project** (all environments).
   Vercel adds the `KV_REST_API_URL` and `KV_REST_API_TOKEN` settings automatically.
4. **Redeploy** once (Deployments → ⋯ on the latest one → Redeploy), or just push any commit.

That's it. Until storage is connected, `/api/community` answers "not configured"
and the game shows no community box. It never shows made-up numbers.

## Notes
- Players are identified per browser, so clearing site data or switching devices
  counts as a new player. A determined person could send fake results; adding
  sign-in later would close that gap.
- Running `npm run dev` locally has no `/api`, so the box doesn't appear there.
  Use `vercel dev` if you want to test it locally.

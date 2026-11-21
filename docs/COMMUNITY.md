# Community stats: setup

After a level is solved, the result panel shows how you compare with
everyone who completed the same level:

> **Better than 72% of players**
> Average **11.4** moves · 1,284 players finished

- **Daily / Hard:** compared with everyone who played that day's board.
- **Unlimited:** compared with everyone who played the same board.
- "Better than" means fewer moves; with equal moves, the faster time wins.

Each finished game sends only: the level, a random device id, moves, time
and hints used. Players can add results but can't read anyone else's.
The database only ever returns totals.

## Setup (about 5 minutes, free tier is plenty)
1. Create a project at supabase.com.
2. Open **SQL Editor**, paste the contents of `server/community.sql`, and click **Run**.
3. Open **Project Settings → API** and copy the **Project URL** and the
   **anon public** key (not the service_role key).
4. Add them to `.env`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
   ```
5. Restart `npm run dev`, or rebuild and redeploy.

Until these are set, the community box simply doesn't appear; the game never
shows made-up numbers.

## Notes
- One result per player per level (a replay doesn't count twice).
- Results that fail to send (e.g. offline) are retried the next time the game opens.
- Players are identified only per browser, so clearing site data or switching
  devices counts as a new player. A determined person could submit fake
  results; adding sign-in later would close that gap.

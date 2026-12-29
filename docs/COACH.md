# The AI coach

After a Daily, Hard or Unlimited board is solved (or given up and revealed), the
result screen offers **Ask the coach**: a chat about that board. It is built with
[AI Connect](https://github.com/tensorpass/aiconnect), so answers run on the
player's own AI account, or on TensorPass's free answers. Blokdle pays nothing
per answer and holds no AI key.

## How it works
The AI never works out the puzzle itself. It gets three read-only tools, which run
in the page on Blokdle's own engine (`src/game/coach.ts`):

| Tool | What it gives |
|---|---|
| `look_at_board` | The solved board, and the player's time, moves, hints and most-moved blocks |
| `explain_solution` | The solver's steps in order, each with the reason that forces it |
| `explain_spot` | Why one block can or can't go at one spot |

`src/engine/explain.ts` turns the solver's ruled-out spots into reasons ("then
nothing can cover row 2, column 2"). When no short reason exists, the tool says so.

It never appears before the answer is out, so it can't spoil a board or replace a
hint.

## Turn it on
1. Sign in at https://plan.tensorpass.app/sites and create a key for your domain.
2. In Vercel → your project → Settings → Environment Variables, add
   `VITE_TENSORPASS_SITE_KEY` = the key (`tpk_…`), then redeploy. The key is public.

Without the key the button stays hidden on the live site. `npm run dev` always
shows it.

The chat's script (about 225 KB gzipped) loads only when a player opens the coach.

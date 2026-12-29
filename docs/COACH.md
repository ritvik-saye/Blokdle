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

`src/engine/explain.ts` turns the solver's ruled-out spots into reasons ("every way
to cover row 2, column 2 leaves a gap the other blocks can't fill"). When no short reason exists, the tool says so.

It never appears before the answer is out, so it can't spoil a board or replace a
hint.

## The site key
The coach is on because `.env.production` holds a TensorPass site key. The key is
public (it ships in the page's code) and works only on `blokdle-phi.vercel.app` and
localhost. Without a key the button stays hidden on the live site. `npm run dev`
always shows it.

If the site moves to another domain:
1. Sign in at https://plan.tensorpass.app/sites and create a key for that domain.
2. Replace `VITE_TENSORPASS_SITE_KEY` in `.env.production` and push. A variable of
   the same name in Vercel's settings wins over the file.

The chat's script (about 225 KB gzipped) loads only when a player opens the coach.

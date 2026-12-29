# Blokdle

A daily block puzzle. Same 8×8 board and the same eight blocks every day; only the
three grey blockers (1×1, 1×2, 1×3) move. Fit every block. There's exactly one way.

- **Daily**: one board for everyone, Monday easiest → Sunday hardest.
- **Hard**: the day's hardest board.
- **Unlimited**: paid, one-time: $9 (Steady and Tricky) or $16 (adds Hard). See `docs/PAYMENTS.md`.
- **Hints**: each one costs a short rewarded ad. See `docs/ADS.md`.
- **Coach**: after a board, ask an AI why it fits that way. Its facts come from the
  game's own solver. See `docs/COACH.md`.

There are no limits: move blocks as often as you like. A move counter and timer track
every level; placing each block once (8 moves) is a perfect game.

## Develop
```bash
npm install
npm run dev      # http://localhost:5199
npm test         # unit tests
npm run audit    # re-verify every puzzle in src/data/deck.json
npm run build
```

## Puzzles
`src/data/deck.json` holds 806 verified layouts (each has exactly one solution and
can be solved by reasoning). Rebuild with `scripts/harvest.ts` then `npm run deck`.

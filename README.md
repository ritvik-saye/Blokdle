# Blokdle

A daily block puzzle. Same 8×8 board and the same eight blocks every day; only the
three grey blockers (1×1, 1×2, 1×3) move. Fit every block. There's exactly one way.

- **Daily**: one board for everyone, Monday easiest → Sunday hardest. One hint.
- **Hard**: the day's hardest board. No hints.
- **Unlimited**: paid ($2/month or $10 lifetime). See `docs/PAYMENTS.md`.

Placing a block is free; picking one back up costs one of three spares. A move counter
and timer track every level.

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

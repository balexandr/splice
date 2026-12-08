# Splice

**[splice.noodlegames.co](https://splice.noodlegames.co)** · part of [NoodleGames](https://noodlegames.co)

A daily word puzzle. Four 7-letter words on a hidden theme are cut into
2-3 letter pieces and mixed with a few decoy pieces. Tap pieces to splice
them back together.

- A full 7-letter build that isn't one of today's words is a miss.
- Peeking at the theme counts as a miss.
- No misses earns three stars. Leaderboard: fewest misses, then time.
- Weekday difficulty: Mon/Tue 2 decoys, Wed-Sat 3, Sun 4.

## Develop

```bash
npm install
npm run dev
npm test
```

## Puzzles

`src/data/puzzles.json` is built by `npm run generate` from
`scripts/themes.mjs`. Generation is append-only: existing days never change.
Rules are in `GAME_DESIGN.md` and re-checked by `tests/puzzles.test.js`.

## Deploy

`npm run deploy` (GitHub Pages, custom domain via `public/CNAME`).

# Splice

Daily word puzzle. Accent tangerine `#ff8a3d` on slate `#0e1214`.
Picked 2026-12-07 from a brainstorm (Fold was prototyped first and
rejected). Prototype kept in `prototype/prototype.html`.

## Rules

- Four 7-letter words share a hidden theme. Each is cut into three pieces
  of 2-3 letters (2+2+3, 2+3+2 or 3+2+2).
- Decoy pieces are mixed into the bank: Mon/Tue 2, Wed/Thu 3, Fri/Sat 3
  (strongest traps), Sun 4.
- Tap a piece to add it to the build; tap it in the build to send it back
  (free). Backspace takes the last piece back, Escape clears.
- At 7 letters the build is judged: one of today's words locks into the
  next row (colors green, yellow, blue, teal; slanted seams mark the
  joins). Anything else is a **miss** and the pieces go back.
- The theme shows as `???`. Peeking costs one miss.
- Stars: 3 for 0 misses, 2 for 1-2, 1 otherwise.
- Pieces leave the bank as soon as their word is found. Pieces in the build
  leave a blank spot until removed. Shuffle reorders what's left.
- Win reveals the decoys and the theme.

## Scoring and sharing

- Leaderboard `splice`: misses ascending, then seconds ascending. Supabase
  row: `('splice', 'asc', 'asc', min_score 0, max_score 999)`. min_score must
  be 0 because a clean game scores 0.
  Display: `Clean · mm:ss` or `N misses · mm:ss`.
- Share text is spoiler-free:
  `Splice #N ⭐⭐☆` / `4 words • 1 miss • 02:10` (+ `👀 theme` if peeked).
- History display matches the leaderboard display.

## Puzzle generation (`scripts/generate-puzzles.mjs`)

- Themes and words are hand-written in `scripts/themes.mjs` (89 themes,
  5+ words each, every word exactly 7 letters, alcohol and blocklist words
  out). Holiday themes are pinned: Christmas 12-25, Valentine's 02-14,
  Halloween 10-31, Thanksgiving 11-25 (2027).
- Themes rest 60+ days; words rest 150+ days (relaxed in steps only if
  stuck).
- Each answer can only be built from its own pieces (by text), so no one
  can strand a word by using another word's pieces.
- No other word from the same theme list can be built from the bank (it
  would be a miss that fits the theme).
- Every decoy forms at least one very common 7-letter word (SCOWL tiers
  10-20, blocklist out) with the real pieces, so each decoy is a real trap.
  No decoy equals a real piece. Trap words never come from the theme list.
- Bank order never puts two pieces of one word next to each other in order.
- Append-only: existing days are never regenerated (`--fresh` only before
  launch). `scripts/review.txt` lists each new day with its traps.
- Calendar: puzzle #1 is 2026-12-08, runs through 2028-03-31 (same end as
  every NoodleGame).

## Tests

- `tests/puzzles.test.js` re-checks every day independently.
- `tests/game.test.js` covers the pure rules and saved-state validation.
- `tests/app.test.jsx` plays through the UI.

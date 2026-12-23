// Builds src/data/puzzles.json: one Splice puzzle per day, EPOCH..END.
//
//   node scripts/generate-puzzles.mjs            append missing days only
//   node scripts/generate-puzzles.mjs --fresh    rebuild every day (only
//                                                before launch!)
//
// Each day: a theme, four 7-letter answers cut into 2-3 letter pieces, and
// decoy pieces. Rules (checked again independently in tests/puzzles.test.js):
// - Each answer can only be built from its own pieces (by text), so nobody
//   can strand a word by using another word's pieces.
// - No other word from the theme can be built from the bank (that would be
//   a "miss" that fits the theme: unfair).
// - Every decoy forms at least one common 7-letter word with real pieces,
//   so every decoy is a trap, and no decoy equals a real piece.
// - Pieces of one word never sit next to each other in order in the bank.
// - Weekday bands: Mon/Tue easy (2 decoys), Wed/Thu medium (3), Fri/Sat
//   hard (3, strongest traps), Sun tough (4, strongest traps).
// - Themes rest 60+ days, words 150+ days (relaxed only if stuck).
// - No piece (answer piece or decoy) reads as crude on its own tile (ASS,
//   CUM...): BAD_PIECES.
// Append-only: existing days are never changed unless --fresh, or
// --redo-bad, which rebuilds FUTURE days that show a BAD_PIECES tile with
// the same theme, words and band (today and earlier never change).
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { THEMES } from './themes.mjs';
import { TRAPS, DICT, isBlocked } from './words.mjs';

const EPOCH = '2026-12-08';
const END = '2028-03-31';
const OUT = new URL('../src/data/puzzles.json', import.meta.url);
const THEME_GAP = 60;
const WORD_GAP = 150;
const SPLITS = [[2, 2, 3], [2, 3, 2], [3, 2, 2]];
const BANDS = ['tough', 'easy', 'easy', 'medium', 'medium', 'hard', 'hard']; // Sun..Sat
const DECOYS = { easy: 2, medium: 3, hard: 3, tough: 4 };

const fresh = process.argv.includes('--fresh');
const redoBad = process.argv.includes('--redo-bad');
const BAD_PIECES = new Set(['ass', 'cum', 'tit', 'fag', 'sex', 'poo', 'pee', 'nig', 'jiz', 'kkk']);
const hasBadPiece = (p) => [...p.cuts.flat(), ...p.decoys].some((x) => BAD_PIECES.has(x));
const todayNY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());

// ── helpers ──────────────────────────────────────────────
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const seedOf = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
const addDays = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 86400000);
const shuffle = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const chunk = (w, s) => { let a = 0; return s.map((n) => w.slice(a, a += n)); };
const counts = (arr) => arr.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {});
const sameBag = (a, b) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

// Every way to build `word` from the bag of piece texts (2-3 letters each).
export function buildWays(word, bag, limit = 50) {
  const out = [];
  const have = { ...bag };
  (function go(at, path) {
    if (out.length >= limit) return;
    if (at === word.length) { out.push(path.slice()); return; }
    for (const n of [2, 3]) {
      const p = word.slice(at, at + n);
      if (p.length === n && have[p] > 0) { have[p]--; path.push(p); go(at + n, path); path.pop(); have[p]++; }
    }
  })(0, []);
  return out;
}

const themes = THEMES.map((t) => ({ ...t, list: t.words.split(/\s+/) }));
for (const t of themes) {
  for (const w of t.list) {
    if (!/^[a-z]{7}$/.test(w)) throw new Error(`${t.name}: "${w}" is not 7 letters`);
    if (isBlocked(w)) throw new Error(`${t.name}: "${w}" is blocked`);
  }
  if (new Set(t.list).size !== t.list.length) throw new Error(`${t.name}: duplicate word`);
  if (t.list.length < 5) throw new Error(`${t.name}: needs 5+ words`);
}
const notInDict = [...new Set(themes.flatMap((t) => t.list).filter((w) => !DICT.has(w)))];

// ── one puzzle ───────────────────────────────────────────
function makePuzzle(theme, words, band, r) {
  const need = DECOYS[band];
  for (let attempt = 0; attempt < 60; attempt++) {
    const cuts = words.map((w) => chunk(w, SPLITS[Math.floor(r() * 3)]));
    const real = cuts.flat();
    if (real.some((x) => BAD_PIECES.has(x))) continue;
    const realBag = counts(real);

    // Decoy candidates: a 2-3 letter chunk that, with real pieces, makes a
    // common word that isn't an answer or a theme word.
    const traps = {};
    for (const w of TRAPS) {
      if (theme.list.includes(w)) continue;
      for (const s of SPLITS) {
        const cs = chunk(w, s), used = {};
        const missing = cs.filter((c) => { used[c] = (used[c] || 0) + 1; return used[c] > (realBag[c] || 0); });
        if (missing.length === 1 && !realBag[missing[0]]) (traps[missing[0]] ||= new Set()).add(w);
      }
    }
    let ranked = Object.entries(traps).filter(([d]) => !BAD_PIECES.has(d)).map(([d, ws]) => ({ d, ws: [...ws].sort() }));
    ranked = band === 'hard' || band === 'tough'
      ? ranked.sort((a, b) => b.ws.length - a.ws.length || (a.d < b.d ? -1 : 1))
      : shuffle(ranked.sort((a, b) => (a.d < b.d ? -1 : 1)), r);

    const decoys = [];
    for (const c of ranked) {
      if (decoys.length === need) break;
      if (decoys.some((x) => x.d === c.d)) continue;
      // Don't let two decoys only trap the same single word.
      if (c.ws.every((w) => decoys.some((x) => x.ws.includes(w)))) continue;
      const bag = counts([...real, ...decoys.map((x) => x.d), c.d]);
      if (theme.list.some((tw) => !words.includes(tw) && buildWays(tw, bag, 1).length)) continue;
      if (words.some((w, i) => buildWays(w, bag).some((way) => !sameBag(way, cuts[i])))) continue;
      decoys.push(c);
    }
    if (decoys.length < need) continue;

    // Final whole-bank checks.
    const bag = counts([...real, ...decoys.map((x) => x.d)]);
    if (theme.list.some((tw) => !words.includes(tw) && buildWays(tw, bag, 1).length)) continue;
    if (words.some((w, i) => buildWays(w, bag).some((way) => !sameBag(way, cuts[i])))) continue;

    // Bank order: no word's pieces next to each other in reading order.
    const tagged = [...cuts.flatMap((c, wi) => c.map((p, k) => ({ p, wi, k }))), ...decoys.map((x) => ({ p: x.d, wi: -1 }))];
    let bank = null;
    for (let s = 0; s < 200 && !bank; s++) {
      const order = shuffle(tagged.slice(), r);
      const ok = order.every((x, i) => i === 0 || x.wi < 0 || order[i - 1].wi !== x.wi);
      // Also by text: no two neighbors that read as consecutive pieces of
      // any answer (repeated texts like PA can belong to several words).
      const giveaway = order.some((x, i) => i > 0 && cuts.some((c) => c.some((q, j) => j > 0 && c[j - 1] === order[i - 1].p && q === x.p)));
      if (ok && !giveaway) bank = order.map((x) => x.p);
    }
    if (!bank) continue;
    return { theme: theme.name, band, words, cuts, decoys: decoys.map((x) => x.d), bank, traps: decoys.map((x) => x.ws.slice(0, 4)) };
  }
  return null;
}

// ── calendar ─────────────────────────────────────────────
const existing = !fresh && existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
const out = {};
const themeLast = {}, wordLast = {};
const note = (d, p) => { themeLast[p.theme] = d; p.words.forEach((w) => { wordLast[w] = d; }); };

let reviews = [];
for (let d = EPOCH; d <= END; d = addDays(d, 1)) {
  if (existing[d] && redoBad && d > todayNY && hasBadPiece(existing[d])) {
    const p = existing[d];
    const theme = themes.find((t) => t.name === p.theme);
    const made = makePuzzle(theme, p.words, p.band, rng(seedOf(`${d}:redo`)));
    if (!made) throw new Error(`${d}: could not rebuild ${p.words.join(' ')}`);
    out[d] = made; note(d, made);
    reviews.push(`${d} ${made.band.padEnd(6)} ${made.theme.padEnd(18)} ${made.words.join(' ')} | decoys ${made.decoys.join(' ')} -> ${made.traps.map((t) => t.join('/')).join(', ')}`);
    continue;
  }
  if (existing[d]) { out[d] = existing[d]; note(d, existing[d]); continue; }
  const r = rng(seedOf(d));
  const band = BANDS[new Date(`${d}T12:00:00Z`).getUTCDay()];
  const md = d.slice(5);
  const pinned = themes.find((t) => t.pin?.includes(md));
  let made = null;
  for (const [tGap, wGap] of [[THEME_GAP, WORD_GAP], [THEME_GAP, 100], [40, 100], [40, 60], [20, 30], [0, 14]]) {
    const pool = pinned ? [pinned] : themes.filter((t) => !t.pin && (!themeLast[t.name] || daysBetween(themeLast[t.name], d) >= tGap));
    // Least recently used themes first, random among ties.
    const order = shuffle(pool.slice(), r).sort((a, b) => (themeLast[a.name] || '0') < (themeLast[b.name] || '0') ? -1 : (themeLast[a.name] || '0') > (themeLast[b.name] || '0') ? 1 : 0);
    for (const t of order) {
      const free = t.list.filter((w) => !wordLast[w] || daysBetween(wordLast[w], d) >= wGap);
      if (free.length < 4) continue;
      const fresh4 = shuffle(free.slice(), r).sort((a, b) => (wordLast[a] || '0') < (wordLast[b] || '0') ? -1 : (wordLast[a] || '0') > (wordLast[b] || '0') ? 1 : 0);
      // Try a few word sets for this theme.
      for (let k = 0; k < 6 && !made; k++) {
        const pick = k === 0 ? fresh4.slice(0, 4) : shuffle(free.slice(), r).slice(0, 4);
        made = makePuzzle(t, pick, band, r);
      }
      if (made) break;
    }
    if (made) break;
    if (pinned) throw new Error(`${d}: pinned theme ${pinned.name} failed`);
  }
  if (!made) throw new Error(`${d}: no puzzle`);
  out[d] = made; note(d, made);
  reviews.push(`${d} ${made.band.padEnd(6)} ${made.theme.padEnd(18)} ${made.words.join(' ')} | decoys ${made.decoys.join(' ')} -> ${made.traps.map((t) => t.join('/')).join(', ')}`);
}

// Strip review-only fields before saving.
const saved = Object.fromEntries(Object.entries(out).map(([d, { traps, ...p }]) => [d, p]));
writeFileSync(OUT, JSON.stringify(saved, null, 0).replace(/},"/g, '},\n"') + '\n');
// review.txt keeps every day; new or rebuilt days replace their old line.
const REVIEW = new URL('./review.txt', import.meta.url);
const log = new Map((existsSync(REVIEW) && !fresh ? readFileSync(REVIEW, 'utf8').split('\n').filter(Boolean) : []).map((l) => [l.slice(0, 10), l]));
for (const l of reviews) log.set(l.slice(0, 10), l);
writeFileSync(REVIEW, [...log.keys()].sort().map((k) => log.get(k)).join('\n') + '\n');

const days = Object.keys(saved);
const themeCount = counts(days.map((d) => saved[d].theme));
const wordCount = counts(days.flatMap((d) => saved[d].words));
console.log(`${days.length} days ${days[0]}..${days.at(-1)}, ${reviews.length} new`);
console.log(`themes used: ${Object.keys(themeCount).length}/${themes.length}, words used: ${Object.keys(wordCount).length}, max word uses: ${Math.max(...Object.values(wordCount))}`);
if (notInDict.length) console.log(`review spelling (not in dictionary): ${notInDict.join(' ')}`);

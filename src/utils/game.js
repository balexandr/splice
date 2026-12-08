// Pure game rules: daily key, numbering, building words from pieces, stars,
// share text, countdown, saved-state handling. No React, so it is unit
// tested directly.

export const EPOCH = '2026-12-08'; // puzzle #1
export const STORAGE_KEY = 'splice-game-state';
export const WORD_LEN = 7;

// Everyone gets the same puzzle on the same calendar day, US Eastern.
export function getTodayKey(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now);
}

export function puzzleNumberFor(dateKey) {
  return Math.floor((new Date(dateKey) - new Date(EPOCH)) / 86400000) + 1;
}

export function formatTime(seconds) {
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

// ── Building ──────────────────────────────────────────────

// Pieces are referred to by their index in puzzle.bank.
export const textOf = (puzzle, ids) => ids.map((id) => puzzle.bank[id]).join('');

// Ids already locked into found words.
export const usedIds = (found) => new Set(found.flatMap((f) => f.ids));

// Can piece `id` go on the end of the current build?
export function canAdd(puzzle, found, build, id) {
  if (!Number.isInteger(id) || id < 0 || id >= puzzle.bank.length) return false;
  if (build.includes(id) || usedIds(found).has(id)) return false;
  return textOf(puzzle, build).length + puzzle.bank[id].length <= WORD_LEN;
}

// A full build is either one of today's words not found yet, or a miss.
// Returns null while the build is still short.
export function judge(puzzle, found, build) {
  const text = textOf(puzzle, build);
  if (text.length < WORD_LEN) return null;
  const w = puzzle.words.indexOf(text);
  if (w >= 0 && !found.some((f) => f.w === w)) return { kind: 'found', w, text };
  return { kind: 'miss', text, repeat: w >= 0 };
}

// Where the joins fall in a found word (letter indexes that start a piece,
// after the first).
export function joinsOf(puzzle, ids) {
  const out = [];
  let at = 0;
  ids.forEach((id, k) => { if (k) out.push(at); at += puzzle.bank[id].length; });
  return out;
}

// Bank ids that are decoys (for the end-of-game reveal).
export function decoyIds(puzzle) {
  const left = [...puzzle.decoys];
  const out = [];
  // Decoys never equal a real piece, so matching by text is exact.
  puzzle.bank.forEach((p, id) => {
    const k = left.indexOf(p);
    if (k >= 0) { out.push(id); left.splice(k, 1); }
  });
  return out;
}

// ── Scoring ───────────────────────────────────────────────

// A miss is a wrong 7-letter build. Peeking at the theme counts as one.
export const slipsOf = (misses, themeShown) => misses + (themeShown ? 1 : 0);

// 3 = clean, 2 = one or two misses, 1 = any finish.
export function starsFor(slips) {
  return slips === 0 ? 3 : slips <= 2 ? 2 : 1;
}

// Spoiler-free: no words, no theme.
export function buildShareText({ puzzleNumber, misses, themeShown, elapsedSeconds }) {
  const stars = starsFor(slipsOf(misses, themeShown));
  const starRow = '⭐'.repeat(stars) + '☆'.repeat(3 - stars);
  const bits = ['4 words', misses ? `${misses} miss${misses === 1 ? '' : 'es'}` : 'clean', formatTime(elapsedSeconds)];
  if (themeShown) bits.push('👀 theme');
  return `Splice #${puzzleNumber} ${starRow}\n${bits.join(' • ')}`;
}

// ── Calendar ──────────────────────────────────────────────

// Calendar arithmetic on YYYY-MM-DD keys (noon UTC dodges DST edges).
export function addDays(dateKey, n) {
  const d = new Date(`${dateKey}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Offset of New York wall time from UTC at instant `ms`, in ms (e.g. -5h).
function etOffsetMs(ms) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York', hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(new Date(ms)).map((p) => [p.type, Number(p.value)]),
  );
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wall - Math.floor(ms / 1000) * 1000;
}

// Time until the next puzzle: the next midnight in New York, wherever the
// viewer is. DST switches happen at 2am, so midnight is never ambiguous.
export function msUntilNextEtMidnight(now = new Date()) {
  const [y, m, d] = addDays(getTodayKey(now), 1).split('-').map(Number);
  const wallMidnight = Date.UTC(y, m - 1, d);
  let t = wallMidnight - etOffsetMs(wallMidnight);
  t = wallMidnight - etOffsetMs(t);
  return t - now.getTime();
}

// ── Saved state ───────────────────────────────────────────

// A save only carries over if the puzzle content still matches (never
// trust the date key alone).
export function contentFingerprint(p) {
  return `${p.words.join(',')}:${p.bank.join(',')}`;
}

const isCount = (v) => Number.isInteger(v) && v >= 0;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isIdList = (v, n) => Array.isArray(v) && v.every((id) => Number.isInteger(id) && id >= 0 && id < n);

// Today's save for this exact puzzle, normalized, or null. Anything
// malformed or impossible falls back to a fresh game instead of crashing.
export function loadState(dateKey, puzzle) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch { return null; }
  if (!isObject(saved) || saved.dateKey !== dateKey || saved.fingerprint !== contentFingerprint(puzzle)) return null;
  const { found = [], build = [], order, misses = 0, themeShown = false, elapsedSeconds = 0, gameStatus = 'playing', winHandled } = saved;
  const n = puzzle.bank.length;
  if (![misses, elapsedSeconds].every(isCount) || typeof themeShown !== 'boolean') return null;
  if (!Array.isArray(found) || found.length > 4 || !isIdList(build, n)) return null;
  // Each found word must really be that word, built from unused pieces.
  const seen = new Set();
  for (const f of found) {
    if (!isObject(f) || !isCount(f.w) || f.w > 3 || !isIdList(f.ids, n)) return null;
    if (textOf(puzzle, f.ids) !== puzzle.words[f.w]) return null;
    for (const id of f.ids) { if (seen.has(id)) return null; seen.add(id); }
  }
  if (new Set(found.map((f) => f.w)).size !== found.length) return null;
  for (const id of build) { if (seen.has(id)) return null; seen.add(id); }
  if (textOf(puzzle, build).length >= WORD_LEN) return null;
  if (gameStatus !== 'playing' && gameStatus !== 'won') return null;
  if ((gameStatus === 'won') !== (found.length === 4)) return null;
  // Display order: a permutation of some bank ids that still includes
  // every piece not yet locked in (shuffle drops locked ones).
  let ord = null;
  if (isIdList(order, n) && new Set(order).size === order.length) {
    const locked = usedIds(found);
    const has = new Set(order);
    if (puzzle.bank.every((_, id) => locked.has(id) || has.has(id))) ord = order;
  }
  return {
    found, build: gameStatus === 'won' ? [] : build, order: ord, misses, themeShown, elapsedSeconds, gameStatus,
    winHandled: typeof winHandled === 'boolean' ? winHandled : gameStatus === 'won',
  };
}

export function saveState(state) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

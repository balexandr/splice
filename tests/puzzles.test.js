// Every stored puzzle, re-checked from scratch with code written separately
// from the generator: answers really are cut into their pieces, nothing
// else can be built that strands a word or fits the theme, every decoy is
// a real trap, and the calendar runs EPOCH..2028-03-31 with no gaps.
import { describe, it, expect } from 'vitest';
import puzzles from '../src/data/puzzles.json';
import { EPOCH, addDays, WORD_LEN, decoyIds } from '../src/utils/game';
import { THEMES } from '../scripts/themes.mjs';
import { TRAPS, isBlocked } from '../scripts/words.mjs';

const entries = Object.entries(puzzles);
const themeWords = Object.fromEntries(THEMES.map((t) => [t.name, t.words.split(/\s+/)]));
const DECOYS = { easy: 2, medium: 3, hard: 3, tough: 4 };
const BANDS = ['tough', 'easy', 'easy', 'medium', 'medium', 'hard', 'hard'];

// All ways to spell `word` by concatenating pieces from `bag` (multiset).
function spellings(word, bag) {
  const out = [];
  const go = (rest, left, path) => {
    if (!rest) { out.push(path); return; }
    left.forEach((p, i) => {
      if (rest.startsWith(p)) go(rest.slice(p.length), [...left.slice(0, i), ...left.slice(i + 1)], [...path, p]);
    });
  };
  go(word, bag, []);
  return out;
}
const key = (arr) => [...arr].sort().join('|');

// Tiles that read as crude on their own. Days already live on 2026-12-23
// were checked and had none; every later day must stay clean.
const BAD_PIECES = new Set(['ass', 'cum', 'tit', 'fag', 'sex', 'poo', 'pee', 'nig', 'jiz', 'kkk']);

// Words cut from a theme for being too obscure (2026-12-23) stay valid on
// days that had already gone out by then.
const RETIRED = { '2026-12-22': ['isotope', 'pipette'], '2026-12-23': ['canasta'] };

describe('clean tiles', () => {
  it('no answer piece or decoy reads as crude', () => {
    const bad = entries.filter(([, p]) => [...p.cuts.flat(), ...p.decoys].some((x) => BAD_PIECES.has(x))).map(([d]) => d);
    expect(bad).toEqual([]);
  });
});

describe('puzzle calendar', () => {
  it('starts at the epoch and has no gaps', () => {
    expect(entries[0][0]).toBe(EPOCH);
    entries.forEach(([d], k) => expect(d).toBe(addDays(EPOCH, k)));
  });

  it('runs through 2028-03-31, the same end date as every NoodleGame', () => {
    expect(entries.at(-1)[0]).toBe('2028-03-31');
  });

  it('rests each word 30+ days and each theme 20+ days (holidays aside)', () => {
    const lastWord = {}, lastTheme = {};
    for (const [d, p] of entries) {
      for (const w of p.words) {
        if (lastWord[w]) expect((new Date(d) - new Date(lastWord[w])) / 86400000).toBeGreaterThanOrEqual(30);
        lastWord[w] = d;
      }
      if (lastTheme[p.theme]) expect((new Date(d) - new Date(lastTheme[p.theme])) / 86400000).toBeGreaterThanOrEqual(20);
      lastTheme[p.theme] = d;
    }
  });

  it('puts the holiday themes on their days', () => {
    expect(puzzles['2026-12-25'].theme).toBe('Christmas');
    expect(puzzles['2027-12-25'].theme).toBe('Christmas');
    expect(puzzles['2027-02-14'].theme).toBe('Love');
    expect(puzzles['2028-02-14'].theme).toBe('Love');
    expect(puzzles['2027-10-31'].theme).toBe('Halloween');
    expect(puzzles['2027-11-25'].theme).toBe('Thanksgiving');
  });
});

describe.each(entries)('%s', (date, p) => {
  const real = p.cuts.flat();

  it('is well formed for its weekday', () => {
    expect(p.band).toBe(BANDS[new Date(`${date}T12:00:00Z`).getUTCDay()]);
    expect(p.decoys).toHaveLength(DECOYS[p.band]);
    expect(p.words).toHaveLength(4);
    expect(new Set(p.words).size).toBe(4);
    p.words.forEach((w, i) => {
      expect(w).toMatch(new RegExp(`^[a-z]{${WORD_LEN}}$`));
      if (!(RETIRED[date] || []).includes(w)) expect(themeWords[p.theme]).toContain(w);
      expect(p.cuts[i].join('')).toBe(w);
      expect(p.cuts[i]).toHaveLength(3);
      for (const c of p.cuts[i]) expect(c.length === 2 || c.length === 3).toBe(true);
    });
  });

  it('has a bank of exactly the pieces plus the decoys', () => {
    expect(key(p.bank)).toBe(key([...real, ...p.decoys]));
    expect(decoyIds(p).map((id) => p.bank[id]).sort()).toEqual([...p.decoys].sort());
  });

  it('never lets an answer use another word\'s pieces', () => {
    p.words.forEach((w, i) => {
      for (const s of spellings(w, p.bank)) expect(key(s)).toBe(key(p.cuts[i]));
    });
  });

  it('cannot build any other word from the theme', () => {
    for (const tw of themeWords[p.theme]) {
      if (!p.words.includes(tw)) expect(spellings(tw, p.bank)).toEqual([]);
    }
  });

  it('makes every decoy a real trap', () => {
    for (const d of p.decoys) {
      expect(real).not.toContain(d);
      const trap = [...TRAPS].some((t) => !themeWords[p.theme].includes(t)
        && spellings(t, [...real, d]).some((s) => s.includes(d)));
      expect(trap).toBe(true);
    }
  });

  it('never shows two pieces of one word next to each other in order', () => {
    for (let k = 1; k < p.bank.length; k++) {
      for (const c of p.cuts) {
        for (let j = 1; j < c.length; j++) expect(p.bank[k - 1] === c[j - 1] && p.bank[k] === c[j]).toBe(false);
      }
    }
  });

  it('uses only clean words', () => {
    for (const w of p.words) expect(isBlocked(w)).toBe(false);
  });
});

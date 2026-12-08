// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import {
  textOf, canAdd, judge, joinsOf, decoyIds, usedIds, slipsOf, starsFor, buildShareText,
  puzzleNumberFor, EPOCH, contentFingerprint, loadState, saveState, STORAGE_KEY,
} from '../src/utils/game';

// A hand-built puzzle: PANCAKE OATMEAL WAFFLES SAUSAGE, decoys DDL RTI SS.
const P = {
  theme: 'Breakfast', band: 'medium',
  words: ['pancake', 'oatmeal', 'waffles', 'sausage'],
  cuts: [['pa', 'nca', 'ke'], ['oat', 'me', 'al'], ['wa', 'ffl', 'es'], ['sa', 'us', 'age']],
  decoys: ['ddl', 'rti', 'ss'],
  bank: ['ke', 'oat', 'ddl', 'wa', 'nca', 'us', 'me', 'rti', 'es', 'pa', 'age', 'al', 'ss', 'ffl', 'sa'],
};
const id = (t) => P.bank.indexOf(t);
const ids = (...ts) => ts.map(id);

describe('building', () => {
  it('reads pieces by bank index', () => {
    expect(textOf(P, ids('pa', 'nca', 'ke'))).toBe('pancake');
  });

  it('only adds unused pieces that fit in 7 letters', () => {
    expect(canAdd(P, [], [], id('pa'))).toBe(true);
    expect(canAdd(P, [], ids('pa'), id('pa'))).toBe(false); // already in the build
    expect(canAdd(P, [{ w: 0, ids: ids('pa', 'nca', 'ke') }], [], id('pa'))).toBe(false); // locked in
    expect(canAdd(P, [], ids('oat', 'me'), id('ddl'))).toBe(false); // 8 letters
    expect(canAdd(P, [], [], 99)).toBe(false);
  });

  it('judges a full build: answer, miss, or still short', () => {
    expect(judge(P, [], ids('pa', 'nca'))).toBe(null);
    expect(judge(P, [], ids('pa', 'nca', 'ke'))).toEqual({ kind: 'found', w: 0, text: 'pancake' });
    expect(judge(P, [], ids('pa', 'ddl', 'es'))).toEqual({ kind: 'miss', text: 'paddles', repeat: false });
  });

  it('knows where the joins are and which pieces are decoys', () => {
    expect(joinsOf(P, ids('pa', 'nca', 'ke'))).toEqual([2, 5]);
    expect(decoyIds(P).map((i) => P.bank[i]).sort()).toEqual(['ddl', 'rti', 'ss']);
    expect([...usedIds([{ w: 0, ids: [1, 2] }])]).toEqual([1, 2]);
  });
});

describe('scoring and share', () => {
  it('counts a theme peek as a miss and stars by misses', () => {
    expect(slipsOf(1, true)).toBe(2);
    expect(starsFor(0)).toBe(3);
    expect(starsFor(2)).toBe(2);
    expect(starsFor(3)).toBe(1);
  });

  it('builds spoiler-free share text', () => {
    expect(buildShareText({ puzzleNumber: 4, misses: 0, themeShown: false, elapsedSeconds: 83 }))
      .toBe('Splice #4 ⭐⭐⭐\n4 words • clean • 01:23');
    const messy = buildShareText({ puzzleNumber: 9, misses: 1, themeShown: true, elapsedSeconds: 5 });
    expect(messy).toBe('Splice #9 ⭐⭐☆\n4 words • 1 miss • 00:05 • 👀 theme');
    expect(messy).not.toMatch(/breakfast|pancake/i);
  });

  it('numbers puzzles from the epoch', () => {
    expect(puzzleNumberFor(EPOCH)).toBe(1);
  });
});

describe('saved state', () => {
  const DAY = '2026-12-20';
  const base = {
    dateKey: DAY, fingerprint: contentFingerprint(P),
    found: [{ w: 0, ids: ids('pa', 'nca', 'ke') }], build: ids('oat'), order: P.bank.map((_, i) => i),
    misses: 1, themeShown: false, elapsedSeconds: 12, gameStatus: 'playing', winHandled: false,
  };
  beforeEach(() => localStorage.clear());

  it('round-trips a valid save', () => {
    saveState(base);
    expect(loadState(DAY, P)).toMatchObject({ found: base.found, build: base.build, misses: 1, elapsedSeconds: 12 });
  });

  it('rejects another day or another puzzle', () => {
    saveState(base);
    expect(loadState('2026-12-21', P)).toBe(null);
    expect(loadState(DAY, { ...P, bank: [...P.bank].reverse() })).toBe(null);
  });

  it('rejects impossible saves', () => {
    const bad = [
      { found: [{ w: 1, ids: ids('pa', 'nca', 'ke') }] }, // pieces don't spell that word
      { found: [{ w: 0, ids: ids('pa', 'nca', 'ke') }, { w: 0, ids: ids('pa', 'nca', 'ke') }] },
      { build: ids('pa') }, // piece used twice
      { build: ids('oat', 'me', 'al') }, // a full build is never saved
      { gameStatus: 'won' }, // won without four words
      { misses: -1 },
      { themeShown: 'yes' },
    ];
    for (const patch of bad) {
      saveState({ ...base, ...patch });
      expect(loadState(DAY, P)).toBe(null);
    }
    localStorage.setItem(STORAGE_KEY, '{not json');
    expect(loadState(DAY, P)).toBe(null);
  });

  it('drops a display order that loses a piece', () => {
    saveState({ ...base, order: [0, 1, 2] });
    expect(loadState(DAY, P).order).toBe(null);
  });
});

// @vitest-environment jsdom
// Full-app checks: building words through the UI, misses, the theme peek,
// the win firing its side effects once, reloads, corrupt saves, shuffle,
// and midnight rollover.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import puzzles from '../src/data/puzzles.json';
import { STORAGE_KEY } from '../src/utils/game';

vi.mock('../src/lib/history', () => ({ recordHistory: vi.fn() }));
vi.mock('../src/utils/leaderboard', async (orig) => ({
  ...(await orig()),
  fetchTodayBoard: vi.fn(() => Promise.resolve({ rows: [], config: null })),
}));
vi.mock('../src/utils/shareAll', async (orig) => ({ ...(await orig()), recordTodayShare: vi.fn() }));

const { default: App } = await import('../src/App');
const { recordHistory } = await import('../src/lib/history');
const { recordTodayShare } = await import('../src/utils/shareAll');

const DAY = '2026-12-11';
const NEXT = '2026-12-12';
const P = puzzles[DAY];
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY));
const statValue = (label) => screen.getByText(label, { selector: 'span' }).nextSibling.textContent;

// Click a bank piece by its text (the first one still available).
function tapPiece(text) {
  const btn = screen.getAllByRole('button', { name: `Add ${text}` }).find((b) => !b.disabled);
  act(() => { fireEvent.click(btn); });
}
const spell = (w) => P.cuts[w].forEach(tapPiece);

// A decoy plus two real pieces (from words 1-3, so word 0 can be found
// first) making a 7-letter string that isn't an answer.
function missPieces() {
  const real = P.cuts.slice(1).flat();
  for (const d of P.decoys) {
    for (const a of real) for (const b of real) {
      if (a === b) continue;
      for (const seq of [[d, a, b], [a, d, b], [a, b, d]]) {
        const s = seq.join('');
        if (s.length === 7 && !P.words.includes(s)) return seq;
      }
    }
  }
  return null;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('splice-how-to-play-seen', '1');
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(new Date(`${DAY}T15:00:00Z`));
  window.matchMedia ||= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  vi.clearAllMocks();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Splice app', () => {
  it('shows today\'s bank with the theme hidden', () => {
    render(<App />);
    expect(screen.getAllByRole('button', { name: /^Add / })).toHaveLength(P.bank.length);
    expect(screen.getByText('???')).toBeTruthy();
    expect(screen.queryByText(P.theme)).toBe(null);
  });

  it('locks in an answer and counts a wrong word as a miss', () => {
    render(<App />);
    spell(0);
    expect(screen.getByLabelText(P.words[0])).toBeTruthy();
    expect(saved().found).toHaveLength(1);
    const miss = missPieces();
    miss.forEach(tapPiece);
    expect(statValue('Misses')).toBe('1');
    expect(screen.getByText(/isn't one of today's words/)).toBeTruthy();
    expect(saved().build).toEqual([]);
  });

  it('sends a piece back for free', () => {
    render(<App />);
    tapPiece(P.cuts[0][0]);
    act(() => { fireEvent.click(screen.getByRole('button', { name: `Remove ${P.cuts[0][0]}` })); });
    expect(saved().build).toEqual([]);
    expect(statValue('Misses')).toBe('0');
  });

  it('peeking at the theme costs a miss', () => {
    render(<App />);
    act(() => { fireEvent.click(screen.getByRole('button', { name: /Show the theme/ })); });
    expect(screen.getByText(P.theme)).toBeTruthy();
    expect(statValue('Misses')).toBe('1');
  });

  it('wins with four words and fires win effects once, even after reload', () => {
    const { unmount } = render(<App />);
    [0, 1, 2, 3].forEach(spell);
    expect(saved().gameStatus).toBe('won');
    act(() => { vi.advanceTimersByTime(2000); });
    expect(screen.getByText('Seamless')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Play next: Pathways|All done today/ })).toBeTruthy();
    expect(recordHistory).toHaveBeenCalledTimes(1);
    expect(recordHistory).toHaveBeenCalledWith('splice', 'won', expect.stringMatching(/^Clean · /));
    expect(recordTodayShare).toHaveBeenCalledTimes(1);
    expect(recordTodayShare.mock.calls[0][2]).toMatch(/^Splice #4 ⭐⭐⭐/);

    unmount();
    render(<App />);
    expect(recordHistory).toHaveBeenCalledTimes(1);
    expect(recordTodayShare).toHaveBeenCalledTimes(1);
  });

  it('restores a game in progress after reload', () => {
    const { unmount } = render(<App />);
    spell(1);
    tapPiece(P.cuts[2][0]);
    unmount();
    render(<App />);
    expect(screen.getByLabelText(P.words[1])).toBeTruthy();
    expect(screen.getByRole('button', { name: `Remove ${P.cuts[2][0]}` })).toBeTruthy();
  });

  it('falls back to a fresh game on a corrupt save', () => {
    localStorage.setItem(STORAGE_KEY, '{oops');
    render(<App />);
    expect(screen.getAllByRole('button', { name: /^Add / }).filter((b) => !b.disabled)).toHaveLength(P.bank.length);
  });

  it('a found word\'s pieces leave the bank right away', () => {
    render(<App />);
    spell(0);
    const bank = screen.getByLabelText('Pieces');
    expect(bank.querySelectorAll('button')).toHaveLength(P.bank.length - P.cuts[0].length);
  });

  it('shuffle drops used pieces from the bank', () => {
    render(<App />);
    spell(0);
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Shuffle the pieces' })); });
    expect(screen.getAllByRole('button', { name: /^Add / })).toHaveLength(P.bank.length - 3);
  });

  it('rolls over to the next puzzle at midnight ET', () => {
    render(<App />);
    spell(0);
    act(() => {
      vi.setSystemTime(new Date(`${NEXT}T05:00:30Z`));
      vi.advanceTimersByTime(30000);
    });
    expect(screen.getAllByRole('button', { name: /^Add / })).toHaveLength(puzzles[NEXT].bank.length);
  });
});

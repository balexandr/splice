import { useState, useCallback, useEffect, useRef } from 'react';
import puzzles from '../data/puzzles.json';
import {
  puzzleNumberFor, starsFor, slipsOf, buildShareText, contentFingerprint,
  loadState, saveState, canAdd, judge, usedIds,
} from '../utils/game';

const shuffled = (ids) => {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// One day's game. App remounts this per dateKey (see useTodayKey), so all
// state below starts fresh for a new day: today's save if there is one,
// otherwise the untouched puzzle.
export function useGameState(dateKey) {
  const puzzle = puzzles[dateKey] || null;
  const puzzleNumber = puzzleNumberFor(dateKey);
  const fingerprint = puzzle ? contentFingerprint(puzzle) : null;
  const [saved] = useState(() => (puzzle ? loadState(dateKey, puzzle) : null));

  const [found, setFound] = useState(() => saved?.found || []); // [{ w, ids }] in the order found
  const [build, setBuild] = useState(() => saved?.build || []);
  const [order, setOrder] = useState(() => saved?.order || (puzzle ? puzzle.bank.map((_, i) => i) : []));
  const [misses, setMisses] = useState(() => saved?.misses || 0);
  const [themeShown, setThemeShown] = useState(() => saved?.themeShown || false);
  const [gameStatus, setGameStatus] = useState(() => saved?.gameStatus || 'playing');
  const [winHandled, setWinHandled] = useState(() => saved?.winHandled || false);
  const [elapsedSeconds, setElapsedSeconds] = useState(() => saved?.elapsedSeconds || 0);
  const started = !!saved && (saved.found.length > 0 || saved.build.length > 0 || saved.misses > 0 || saved.themeShown);
  const [timerRunning, setTimerRunning] = useState(() => started && saved.gameStatus === 'playing');
  // Drives animations: { kind: 'add' | 'remove' | 'found' | 'miss' | 'full' | 'shuffle' | 'theme', w, text, n }
  const [lastAction, setLastAction] = useState(null);
  const nRef = useRef(0);
  const act = (a) => { nRef.current += 1; setLastAction({ ...a, n: nRef.current }); };

  const elapsedRef = useRef(elapsedSeconds);
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!puzzle) return;
    saveState({ dateKey, fingerprint, found, build, order, misses, themeShown, gameStatus, winHandled, elapsedSeconds });
  }, [found, build, order, misses, themeShown, gameStatus, winHandled, elapsedSeconds, dateKey, fingerprint, puzzle]);

  const markWinHandled = useCallback(() => setWinHandled(true), []);

  // Tap a bank piece: it joins the build. At 7 letters the build is judged.
  const addPiece = useCallback((id) => {
    if (!puzzle || gameStatus !== 'playing') return;
    if (!canAdd(puzzle, found, build, id)) {
      if (!build.includes(id) && !usedIds(found).has(id)) act({ kind: 'full' });
      return;
    }
    setTimerRunning(true);
    const next = [...build, id];
    const verdict = judge(puzzle, found, next);
    if (!verdict) { setBuild(next); act({ kind: 'add', id }); return; }
    setBuild([]);
    if (verdict.kind === 'found') {
      const nextFound = [...found, { w: verdict.w, ids: next }];
      setFound(nextFound);
      if (nextFound.length === 4) { setGameStatus('won'); setTimerRunning(false); }
      act({ kind: 'found', w: verdict.w, text: verdict.text });
    } else {
      setMisses((m) => m + 1);
      act({ kind: 'miss', text: verdict.text, repeat: verdict.repeat });
    }
  }, [puzzle, gameStatus, found, build]);

  // Tap a piece in the build: it goes back to the bank (free).
  const removePiece = useCallback((id) => {
    if (gameStatus !== 'playing' || !build.includes(id)) return;
    setBuild((b) => b.filter((x) => x !== id));
    act({ kind: 'remove', id });
  }, [gameStatus, build]);

  const removeLast = useCallback(() => {
    if (gameStatus !== 'playing' || !build.length) return;
    setBuild((b) => b.slice(0, -1));
    act({ kind: 'remove' });
  }, [gameStatus, build.length]);

  const clearBuild = useCallback(() => {
    if (gameStatus !== 'playing' || !build.length) return;
    setBuild([]);
    act({ kind: 'remove' });
  }, [gameStatus, build.length]);

  // New bank order; pieces already locked into words drop out so the gaps close.
  const shuffle = useCallback(() => {
    if (!puzzle || gameStatus !== 'playing') return;
    const locked = usedIds(found);
    setOrder(shuffled(puzzle.bank.map((_, i) => i).filter((id) => !locked.has(id))));
    act({ kind: 'shuffle' });
  }, [puzzle, gameStatus, found]);

  // Peek at the theme. Counts as one miss.
  const showTheme = useCallback(() => {
    if (!puzzle || gameStatus !== 'playing' || themeShown) return;
    setThemeShown(true);
    setTimerRunning(true);
    act({ kind: 'theme' });
  }, [puzzle, gameStatus, themeShown]);

  const slips = slipsOf(misses, themeShown);
  const stars = starsFor(slips);

  const generateShareText = useCallback(() => {
    if (!puzzle || gameStatus !== 'won') return '';
    return buildShareText({ puzzleNumber, misses, themeShown, elapsedSeconds });
  }, [puzzle, gameStatus, puzzleNumber, misses, themeShown, elapsedSeconds]);

  return {
    puzzle,
    puzzleNumber,
    found,
    build,
    order,
    addPiece,
    removePiece,
    removeLast,
    clearBuild,
    shuffle,
    showTheme,
    themeShown,
    misses,
    slips,
    stars,
    lastAction,
    gameStatus,
    winHandled,
    markWinHandled,
    elapsedSeconds,
    timerRunning,
    started: timerRunning || started || found.length > 0 || build.length > 0,
    generateShareText,
  };
}

import { useState, useEffect, useRef } from 'react';
import { useGameState } from './hooks/useGameState';
import { useStats } from './hooks/useStats';
import { useTodayKey } from './hooks/useTodayKey';
import Board from './components/Board';
import WinScreen from './components/WinScreen';
import HowToPlay from './components/HowToPlay';
import StatsScreen from './components/StatsScreen';
import LeaderboardPanel from './components/LeaderboardPanel';
import styles from './App.module.css';
import { GameLogo } from './components/GameLogo';
import { NoodleLogoIcon } from './components/NoodleLogo';
import { recordTodayShare, getCompletedTodayCount, buildShareAllText, TOTAL_GAMES } from './utils/shareAll';
import { toLeaderboardScore } from './utils/leaderboardScore';
import { fetchTodayBoard, findMyRow, wouldQualify } from './utils/leaderboard';
import { IconCheckmark, IconShare, IconLeaderboard, IconShuffle, IconEye, IconBackspace } from './components/Icons';
import { recordHistory } from './lib/history';
import { formatTime } from './utils/game';
import { shareOrCopy } from './utils/share';
import Presence from './components/Presence';
import { haptic } from './utils/haptics';
import BugReport from './components/BugReport';
import { useShareAllCard } from './utils/useShareAllCard';

const HOW_TO_PLAY_KEY = 'splice-how-to-play-seen';
const WIN_SHEET_DELAY = 1600; // let the rows wave before the card covers them
const BAND_LABEL = { easy: 'Easy', medium: 'Medium', hard: 'Hard', tough: 'Tough' };

// Keyed by date: at midnight ET (tab left open) the whole game remounts on
// the new day's puzzle instead of carrying over yesterday's word.
export default function App() {
  const dateKey = useTodayKey();
  return <Game key={dateKey} dateKey={dateKey} />;
}

function Game({ dateKey }) {
  const {
    puzzle, puzzleNumber, found, build, order, addPiece, removePiece, removeLast, clearBuild, shuffle,
    showTheme, themeShown, misses, slips, stars, lastAction,
    gameStatus, winHandled, markWinHandled, elapsedSeconds, generateShareText,
  } = useGameState(dateKey);

  const { stats, cleanPct, recordGame } = useStats(dateKey);

  const [showHowToPlay, setShowHowToPlay] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [winDismissed, setWinDismissed] = useState(false);
  const [winReady, setWinReady] = useState(false);
  useEffect(() => {
    if (gameStatus !== 'won') return;
    const t = setTimeout(() => setWinReady(true), lastAction ? WIN_SHEET_DELAY : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus]);
  const [shareAllCount, setShareAllCount] = useState(0);
  const [shareAllCopied, setShareAllCopied] = useState(false);
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    try {
      if (!localStorage.getItem(HOW_TO_PLAY_KEY)) setShowHowToPlay(true);
    } catch {}
  }, []);

  const dismissHowToPlay = () => {
    setShowHowToPlay(false);
    try { localStorage.setItem(HOW_TO_PLAY_KEY, '1'); } catch {}
  };

  // Light tap on each piece, a stronger one on a word, a buzz on a miss.
  useEffect(() => {
    if (!lastAction) return;
    if (lastAction.kind === 'add') haptic('light');
    if (lastAction.kind === 'found' && gameStatus === 'playing') haptic('light');
    if (lastAction.kind === 'miss' || lastAction.kind === 'full') haptic('error');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastAction?.n]);

  // Win side effects run once per day: winHandled is persisted with the
  // game, so reloading a finished game doesn't re-record history, re-set
  // the share cookie or re-open the leaderboard. The ref covers StrictMode's
  // double effect run.
  const [autoOpenLeaderboard, setAutoOpenLeaderboard] = useState(false);
  const winFired = useRef(false);
  useEffect(() => {
    if (gameStatus !== 'won' || winHandled || winFired.current) return;
    winFired.current = true;
    markWinHandled();
    recordGame(dateKey, { slips, seconds: elapsedSeconds });
    recordTodayShare('splice', dateKey, generateShareText());
    recordHistory('splice', 'won', toLeaderboardScore(slips, elapsedSeconds).scoreDisplay);
    haptic('success');
    setAutoOpenLeaderboard(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus, winHandled]);

  // Auto-opens the leaderboard (initials prompt included) a beat after a
  // qualifying win.
  useEffect(() => {
    if (!autoOpenLeaderboard) return;
    const t = setTimeout(() => {
      const pending = toLeaderboardScore(slips, elapsedSeconds);
      fetchTodayBoard('splice', dateKey).then((board) => {
        if (!board.config) return;
        if (findMyRow('splice', board.rows)) return;
        if (wouldQualify(pending.score, board.rows, board.config)) setShowLeaderboard(true);
      });
    }, 3200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenLeaderboard]);

  // Keyboard: Backspace takes the last piece back, Escape clears the
  // build. Pieces themselves are buttons (Tab + Enter). Ignored while a
  // modal is open.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (showHowToPlay || showStats || showLeaderboard || gameStatus !== 'playing') return;
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Backspace') { e.preventDefault(); removeLast(); }
      if (e.key === 'Escape') clearBuild();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeLast, clearBuild, gameStatus, showHowToPlay, showStats, showLeaderboard]);

  useEffect(() => {
    setShareAllCount(getCompletedTodayCount(dateKey));
  }, [gameStatus, dateKey]);

  const shareAllCard = useShareAllCard(dateKey, shareAllCount);
  const handleShareAll = async () => {
    if (await shareAllCard.share()) return;
    const text = buildShareAllText(dateKey);
    if (!text || !(await shareOrCopy(text))) return;
    setShareAllCopied(true);
    setTimeout(() => setShareAllCopied(false), 2500);
  };

  const footer = (
    <footer className={styles.footer}>
      <a href="https://noodlegames.co" target="_blank" rel="noopener noreferrer" className={styles.footerLogo}>
        <NoodleLogoIcon size={18} /> NoodleGames
      </a>
      {shareAllCount > 0 && (
        <button
          className={`${styles.footerShareAll} ${shareAllCopied ? styles.copied : ''}`}
          onClick={handleShareAll}
        >
          {shareAllCopied
            ? <><IconCheckmark size={13} /> Copied</>
            : <><IconShare size={13} /> Share all completed ({shareAllCount}/{TOTAL_GAMES})</>}
        </button>
      )}
      <BugReport game="Splice" />
      <a href="https://noodlegames.co/privacy" target="_blank" rel="noopener noreferrer" className={styles.footerPrivacy}>Privacy Policy</a>
      <span className={styles.footerCopy}>© {currentYear} NoodleGames.co</span>
    </footer>
  );

  if (!puzzle) {
    return (
      <div className={styles.container}>
        <header className={styles.header}>
          <div className={styles.headerLeft}><Logo /></div>
        </header>
        <div className={styles.noPuzzle}>
          <span className={styles.noPuzzleEmoji}><GameLogo size={44} /></span>
          <p>No puzzle for today yet.</p>
          <p className={styles.muted}>Check back tomorrow!</p>
        </div>
        {footer}
      </div>
    );
  }

  const won = gameStatus === 'won';
  const left = 4 - found.length;
  let note;
  if (won) note = null;
  else if (lastAction?.kind === 'miss') note = <span className={styles.noteBad}>{lastAction.text.toUpperCase()} isn't one of today's words.</span>;
  else if (lastAction?.kind === 'full') note = <span className={styles.noteBad}>Too long. Every word is 7 letters.</span>;
  else if (lastAction?.kind === 'found') note = <><strong className={styles.noteGood}>{lastAction.text.toUpperCase()}!</strong> {left} to go.</>;
  else if (!found.length && !build.length) note = `Splice pieces into four 7-letter words. ${puzzle.decoys.length} pieces are decoys.`;
  else note = `${left} word${left === 1 ? '' : 's'} to go.`;

  return (
    <div className={styles.container}>
      <header className={styles.header}>
        <div className={styles.headerLeft}>
          <Logo />
          {puzzleNumber > 0 && <span className={styles.puzzleNumber}>#{puzzleNumber}</span>}
        </div>
        <div className={styles.headerRight}>
          <button className={styles.iconButton} onClick={() => setShowLeaderboard(true)} aria-label="Leaderboard">
            <IconLeaderboard size={20} />
          </button>
          <button className={styles.iconButton} onClick={() => setShowStats(true)} aria-label="Statistics">
            <svg className={styles.statsIcon} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M4 20H20" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              <rect x="6" y="11" width="2.8" height="7" rx="1" fill="currentColor" />
              <rect x="10.6" y="7" width="2.8" height="11" rx="1" fill="currentColor" opacity="0.9" />
              <rect x="15.2" y="4" width="2.8" height="14" rx="1" fill="currentColor" opacity="0.8" />
            </svg>
          </button>
          <button className={styles.iconButton} onClick={() => setShowHowToPlay(true)} aria-label="How to play">?</button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.goal}>
          <span className={styles.goalText}>
            Theme: <strong className={themeShown || won ? '' : styles.hidden}>{themeShown || won ? puzzle.theme : '???'}</strong>
          </span>
          <span className={styles.band}>{BAND_LABEL[puzzle.band] || ''}</span>
        </div>

        <div className={styles.statusBar}>
          <div className={styles.stat}>
            <span className={styles.statLabel}>Misses</span>
            <span className={`${styles.statValue} ${styles.slipsValue} ${slips ? styles.slipped : ''}`} key={slips}>{slips}</span>
          </div>
          <div className={`${styles.stat} ${styles.statDivided}`}>
            <span className={styles.statLabel}>Time</span>
            <span className={`${styles.statValue} ${styles.timeValue}`}>{formatTime(elapsedSeconds)}</span>
          </div>
          <div className={styles.actions}>
            <button type="button" className={`${styles.actionButton} ${styles.hintButton}`} onClick={showTheme} disabled={won || themeShown} aria-label="Show the theme (counts as a miss)" title="Show theme (+1 miss)">
              <IconEye size={16} />
            </button>
            <button type="button" className={styles.actionButton} onClick={shuffle} disabled={won} aria-label="Shuffle the pieces" title="Shuffle">
              <IconShuffle size={15} />
            </button>
            <button type="button" className={styles.actionButton} onClick={clearBuild} disabled={won || !build.length} aria-label="Clear the word you're building" title="Clear">
              <IconBackspace size={16} />
            </button>
          </div>
        </div>

        <div className={styles.stage}>
          <Board
            puzzle={puzzle}
            found={found}
            build={build}
            order={order}
            lastAction={lastAction}
            won={won}
            onAdd={addPiece}
            onRemove={removePiece}
          />
          <p className={styles.note} aria-live="polite">{note}</p>
        </div>

        {won && winDismissed && (
          <button type="button" className={styles.reopenButton} onClick={() => setWinDismissed(false)}>
            See your result
          </button>
        )}
      </main>

      <Presence show={won && winReady && !winDismissed}>{() => (
        <WinScreen
          puzzle={puzzle}
          puzzleNumber={puzzleNumber}
          found={found}
          slips={slips}
          misses={misses}
          themeShown={themeShown}
          stars={stars}
          elapsedSeconds={elapsedSeconds}
          generateShareText={generateShareText}
          stats={stats}
          cleanPct={cleanPct}
          onDismiss={() => setWinDismissed(true)}
          onViewLeaderboard={() => setShowLeaderboard(true)}
        />
      )}</Presence>

      <Presence show={showHowToPlay}>{() => <HowToPlay onClose={dismissHowToPlay} />}</Presence>
      <Presence show={showStats}>{() => <StatsScreen stats={stats} cleanPct={cleanPct} onClose={() => setShowStats(false)} />}</Presence>
      <Presence show={showLeaderboard}>{() => (
        <LeaderboardPanel
          dateKey={dateKey}
          pendingScore={won ? toLeaderboardScore(slips, elapsedSeconds) : null}
          onClose={() => setShowLeaderboard(false)}
        />
      )}</Presence>

      {footer}
    </div>
  );
}

function Logo() {
  return (
    <h1 className={styles.logo}>
      <GameLogo />
      <span className={styles.logoText} role="img" aria-label="Splice"><span className={styles.logoSpl} aria-hidden="true">Spl</span><i className={styles.logoCut} aria-hidden="true" /><span aria-hidden="true">ice</span></span>
    </h1>
  );
}

import { formatTime } from './game'

// Splice's own definition of winning: fewest misses (wrong words + a theme
// peek), then fastest time (matches 'asc' / 'asc' for 'splice' in
// leaderboard_games). Display text is parsed by the hub's profile
// (noodle_games bestResults.js).
export function toLeaderboardScore(slips, elapsedSeconds) {
  const label = slips === 0 ? 'Clean' : `${slips} miss${slips === 1 ? '' : 'es'}`
  return { score: slips, tiebreak: elapsedSeconds, scoreDisplay: `${label} · ${formatTime(elapsedSeconds)}` }
}

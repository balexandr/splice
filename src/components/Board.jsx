import { useEffect, useState } from 'react';
import styles from './Board.module.css';
import { WORD_LEN, textOf, joinsOf, usedIds, decoyIds } from '../utils/game';

// The four answer rows, the build track, the letter meter and the bank.
// Pure view: all rules live in useGameState / utils/game.
export default function Board({ puzzle, found, build, order, lastAction, won, onAdd, onRemove }) {
  const locked = usedIds(found);
  const len = textOf(puzzle, build).length;
  const decoys = new Set(won ? decoyIds(puzzle) : []);

  // The newest found row pops in; a miss shakes the track.
  const freshRow = lastAction?.kind === 'found' ? found.length - 1 : -1;
  const [shakeKey, setShakeKey] = useState(0);
  useEffect(() => {
    if (lastAction?.kind === 'miss' || lastAction?.kind === 'full') setShakeKey(lastAction.n);
  }, [lastAction]);

  // Deal the bank in on first paint and on every shuffle.
  const [dealKey, setDealKey] = useState(1);
  useEffect(() => {
    if (lastAction?.kind === 'shuffle') setDealKey(lastAction.n + 1);
  }, [lastAction]);

  return (
    <div className={styles.board}>
      <div className={`${styles.rows} ${won ? styles.won : ''}`} role="list" aria-label="Words found">
        {[0, 1, 2, 3].map((k) => {
          const f = found[k];
          if (!f) {
            return (
              <div key={k} className={styles.row} role="listitem" aria-label="Not found yet">
                {Array.from({ length: WORD_LEN }, (_, i) => <span key={i} className={styles.cell} />)}
              </div>
            );
          }
          const joins = new Set(joinsOf(puzzle, f.ids));
          const word = puzzle.words[f.w];
          return (
            <div
              key={k}
              className={`${styles.row} ${styles.done} ${styles[`c${k}`]} ${k === freshRow ? styles.fresh : ''}`}
              style={{ '--r': k }}
              role="listitem"
              aria-label={word}
            >
              {[...word].map((ch, i) => (
                <span key={i} className={`${styles.cell} ${joins.has(i) ? styles.join : ''}`} style={{ '--i': i }} aria-hidden="true">
                  {ch}
                </span>
              ))}
            </div>
          );
        })}
      </div>

      <div key={shakeKey} className={`${styles.track} ${shakeKey ? styles.shake : ''}`} role="status" aria-label={len ? `Building ${textOf(puzzle, build)}` : 'Empty. Tap pieces to splice.'}>
        {build.length === 0 && <span className={styles.trackHint}>tap pieces to splice</span>}
        {build.map((id) => (
          <button key={id} type="button" className={`${styles.piece} ${styles.inTrack}`} onClick={() => onRemove(id)} aria-label={`Remove ${puzzle.bank[id]}`}>
            {puzzle.bank[id]}
          </button>
        ))}
      </div>

      <div className={styles.meter} aria-hidden="true">
        {Array.from({ length: WORD_LEN }, (_, i) => <i key={i} className={`${styles.bar} ${i < len ? styles.barOn : ''}`} />)}
      </div>

      <div key={dealKey} className={`${styles.bank} ${styles.deal}`} aria-label="Pieces">
        {order.filter((id) => !locked.has(id)).map((id, n) => {
          // Pieces in a found word leave the bank; pieces in the build keep
          // their spot (hidden) so the bank doesn't jump while you build.
          const gone = build.includes(id);
          return (
            <button
              key={id}
              type="button"
              className={`${styles.piece} ${gone ? styles.gone : ''} ${decoys.has(id) ? styles.decoy : ''}`}
              style={{ '--i': n }}
              onClick={() => onAdd(id)}
              disabled={gone || won}
              aria-hidden={gone || undefined}
              tabIndex={gone ? -1 : undefined}
              aria-label={decoys.has(id) ? `${puzzle.bank[id]}, decoy` : `Add ${puzzle.bank[id]}`}
            >
              {puzzle.bank[id]}
            </button>
          );
        })}
      </div>
    </div>
  );
}

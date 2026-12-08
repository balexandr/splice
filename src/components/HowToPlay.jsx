import { IconEye, IconStar } from './Icons';
import Tutorial from './Tutorial';
import styles from './HowToPlay.module.css';

// Card 1: PA + NCA + KE slide together and lock in as PANCAKE, on a loop.
function SpliceDemo() {
  return (
    <div className={styles.join} aria-hidden="true">
      {['pa', 'nca', 'ke'].map((p) => <span key={p} className={`${styles.piece} ${styles.joining}`}>{p}</span>)}
    </div>
  );
}

// Card 2: a decoy (DDL) makes a real word that isn't one of today's.
function DecoyDemo() {
  return (
    <div className={styles.decoyWrap} aria-hidden="true">
      <div className={`${styles.join} ${styles.miss}`}>
        <span className={styles.piece}>pa</span>
        <span className={`${styles.piece} ${styles.decoy}`}>ddl</span>
        <span className={styles.piece}>es</span>
      </div>
      <span className={styles.nope}>not today's word</span>
    </div>
  );
}

// Card 3: the theme stays hidden unless you peek, and stars.
function ScoreDemo() {
  return (
    <div className={styles.score} aria-hidden="true">
      <span className={styles.theme}>Theme: <b>???</b></span>
      <div className={styles.buttons}>
        <span className={styles.btn}><IconEye size={14} /></span>
        <span className={styles.stars}>
          {[0, 1, 2].map((i) => <IconStar key={i} size={18} />)}
        </span>
      </div>
    </div>
  );
}

export default function HowToPlay({ onClose }) {
  const cards = [
    { demo: <SpliceDemo />, title: 'Splice the pieces', text: 'Tap pieces to join them. Every answer is a 7-letter word, and there are four to find.' },
    { demo: <DecoyDemo />, title: 'Watch for decoys', text: "A few pieces belong to no answer, and they love making real words that aren't today's. A wrong word is a miss." },
    { demo: <ScoreDemo />, title: 'Keep it clean', text: 'All four words share a hidden theme. Peeking costs a miss. No misses, three stars.' },
  ];
  return <Tutorial cards={cards} onClose={onClose} />;
}

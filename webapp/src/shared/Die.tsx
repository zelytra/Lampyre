import styles from './Die.module.css';
import { PIPS } from './pips';

const FACES = [1, 2, 3, 4, 5, 6];

const Pips = ({ face }: { face: number }) =>
  PIPS[face].map(([x, y]) => <circle key={`${x}${y}`} cx={6 + x * 6} cy={6 + y * 6} r="2.1" />);

/** One face of a die, in the middle of a sentence. */
export function DieFace({ face }: { face: number }) {
  return (
    <svg viewBox="0 0 24 24" className={styles.flat} role="img" aria-label={String(face)}>
      <rect x="1" y="1" width="22" height="22" rx="4" />
      <Pips face={face} />
    </svg>
  );
}

/** The lowest face that passes, and a plus for those above. The words around it say the same. */
export function DieMark({ face }: { face: number }) {
  return (
    <svg viewBox="0 0 34 24" className={styles.mark} aria-hidden="true">
      <rect x="1" y="1" width="22" height="22" rx="4" />
      <Pips face={face} />
      <path d="M29.5 8.5v7M26 12h7" />
    </svg>
  );
}

/** A die that tumbles, then stops on `face`. */
export function DieRoll({ face, label }: { face: number; label: string }) {
  return (
    <div className={styles.die} role="img" aria-label={label} data-face={face}>
      <div className={styles.cube}>
        {FACES.map((side) => (
          <svg key={side} viewBox="0 0 24 24" data-side={side} aria-hidden="true">
            <rect width="24" height="24" rx="3" />
            <Pips face={side} />
          </svg>
        ))}
      </div>
    </div>
  );
}

import { useId } from 'react';
import styles from './Medal.module.css';

/** What the expedition is worth: a coin on two ropes, with a glow-worm on it, lit or not. */
export function Medal({ lit, className = '' }: { lit: boolean; className?: string }) {
  const metal = useId();
  return (
    <svg
      viewBox="0 0 120 148"
      className={`${styles.medal} ${className}`}
      data-lit={lit}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={metal} cx="36%" cy="28%" r="80%">
          <stop offset="0" className={styles.shine} />
          <stop offset="0.45" className={styles.body} />
          <stop offset="1" className={styles.shade} />
        </radialGradient>
      </defs>
      {['M26 0L55 52', 'M94 0L65 52'].map((rope) => (
        <g key={rope}>
          <path d={rope} className={styles.rope} />
          <path d={rope} className={styles.weave} />
        </g>
      ))}
      <circle cx="60" cy="56" r="7" className={styles.ring} />
      <circle cx="60" cy="102" r="43" fill={`url(#${metal})`} />
      <circle cx="60" cy="102" r="38.5" className={styles.notches} />
      <circle cx="60" cy="102" r="34" className={styles.line} />
      <path d="M43 121L60 79L77 121" className={styles.letter} />
      <path d="M60 104V128" className={styles.thread} />
      <circle cx="60" cy="104" r="9" className={styles.halo} />
      <circle cx="60" cy="104" r="4.5" className={styles.lamp} />
      {!lit && <path d="M88 71L74 90L82 97L66 112" className={styles.crack} />}
    </svg>
  );
}

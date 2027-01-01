import { type CSSProperties, useId, useMemo } from 'react';
import { randomFrom } from '../scene/layout';
import styles from './CaveArt.module.css';

/** Rock that comes down from the top of a picture or up from its bottom, in a box of 100 by 100. */
function rock(random: () => number, from: 0 | 100, depth: number, spikes: number) {
  const way = from ? -1 : 1;
  const points = Array.from({ length: spikes * 2 + 1 }, (_, index) => {
    const x = (index / (spikes * 2)) * 110 - 5 + (random() - 0.5) * 5;
    // Nothing hangs in the middle, where the light is.
    const aside = Math.abs(x - 50) / 50;
    const far = index % 2 ? depth * (0.35 + aside * 0.75) * (0.5 + random() * 0.9) : depth * 0.16;
    return `${x.toFixed(1)} ${(from + way * far).toFixed(1)}`;
  });
  return `M-5 ${from}L${points.join('L')}L105 ${from}Z`;
}

interface CaveArtProps {
  /** The colour of the light at the end of the cave. */
  tint: string;
  seed: number;
  className?: string;
}

/** The picture at the back of a card: a cave, with a light at its end. */
export function CaveArt({ tint, seed, className = '' }: CaveArtProps) {
  const light = useId();
  const { far, near, sparks } = useMemo(() => {
    const random = randomFrom(seed);
    return {
      far: rock(random, 0, 42, 8) + rock(random, 100, 34, 7),
      near: rock(random, 0, 30, 5) + rock(random, 100, 24, 6),
      sparks: Array.from({ length: 26 }, () => {
        const side = random() > 0.5 ? 1 : -1;
        return {
          x: 50 + side * (26 + random() * 24),
          y: 30 + random() * 66,
          size: 0.3 + random() * 0.8,
        };
      }),
    };
  }, [seed]);
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMid slice"
      className={`${styles.art} ${className}`}
      style={{ '--tint': tint } as CSSProperties}
      aria-hidden="true"
    >
      <radialGradient id={light} cx="50%" cy="46%" r="62%">
        <stop offset="0" className={styles.end} />
        <stop offset="0.4" className={styles.way} />
        <stop offset="1" className={styles.dark} />
      </radialGradient>
      <rect width="100" height="100" fill={`url(#${light})`} />
      <path d={far} className={styles.far} />
      <path d={near} className={styles.near} />
      {sparks.map(({ x, y, size }) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r={size} className={styles.spark} />
      ))}
    </svg>
  );
}

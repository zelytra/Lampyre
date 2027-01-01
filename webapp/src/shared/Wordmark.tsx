import { useTranslation } from 'react-i18next';
import styles from './Wordmark.module.css';

/** The letters, drawn with one line, each from its own left edge. */
const LETTERS: [x: number, path: string][] = [
  [0, 'M0 0V100H44'],
  [62, 'M0 100L36 0L72 100'],
  [158, 'M0 100V0L36 58L72 0V100'],
  [258, 'M0 100V0H30a28 28 0 0 1 0 56H0'],
  [330, 'M0 0L33 52L66 0M33 52V100'],
  [420, 'M0 100V0H30a28 28 0 0 1 0 56H0M28 56L58 100'],
  [504, 'M46 0H0V100H46M0 50H38'],
];

/** The name of the game. The bar of its A is a bead, hanging from its thread. */
export function Wordmark({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <h1 className={`${styles.wordmark} ${className}`}>
      <svg viewBox="-6 -6 562 158" role="img" aria-label={t('app.name')}>
        {/* The side first, all of it, for no letter to lie under that of its neighbour. */}
        {(['side', 'letter'] as const).map((layer) => (
          <g key={layer} transform={layer === 'side' ? 'translate(0 5)' : undefined}>
            {LETTERS.map(([x, path]) => (
              <path key={x} d={path} transform={`translate(${x})`} className={styles[layer]} />
            ))}
          </g>
        ))}
        <path d="M98 62V138" className={styles.thread} />
        <circle cx="98" cy="62" r="11" className={styles.bead} />
        <circle cx="98" cy="98" r="4" className={styles.bead} />
        <circle cx="98" cy="119" r="4" className={styles.bead} />
        <circle cx="98" cy="140" r="5" className={styles.bead} />
      </svg>
    </h1>
  );
}

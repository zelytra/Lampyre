import styles from './Icon.module.css';
import { type IconName, SHAPES } from './icons';

/** A sign beside words that say the same: it is silent. */
export function Icon({ name, spent = false }: { name: IconName; spent?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={styles.icon}
      data-icon={name}
      data-spent={spent}
      aria-hidden="true"
    >
      <path d={SHAPES[name]} />
    </svg>
  );
}

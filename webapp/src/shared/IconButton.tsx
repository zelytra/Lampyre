import { Button } from './Button';
import styles from './IconButton.module.css';

interface IconButtonProps {
  label: string;
  /** What is drawn, in a square of 24. */
  path: string;
  onClick: () => void;
}

export function IconButton({ label, path, onClick }: IconButtonProps) {
  return (
    <Button
      look="quiet"
      className={styles.button}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={path} />
      </svg>
    </Button>
  );
}

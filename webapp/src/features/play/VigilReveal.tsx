import { useTranslation } from 'react-i18next';
import type { Cue } from '../../game/store';
import styles from './VigilReveal.module.css';

/** A vigil that passes, in large letters over the board. */
export function VigilReveal({ cue }: { cue: Cue | null }) {
  const { t } = useTranslation();
  if (cue?.event.type !== 'vigilPassed') return null;
  return (
    <div key={cue.id} className={styles.reveal} role="status">
      <strong>{t('journal.vigilPassed', { vigil: cue.event.vigil })}</strong>
    </div>
  );
}

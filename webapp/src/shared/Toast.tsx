import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGame } from '../game/store';
import styles from './Toast.module.css';

const SHOWN_FOR = 3500;

/** Says why the server refused something. */
export function Toast() {
  const { t } = useTranslation();
  const refusal = useGame((state) => state.refusal);
  // One already on screen when this mounts belongs to another page.
  const [dismissed, setDismissed] = useState(refusal?.id);
  useEffect(() => {
    if (!refusal) return;
    const timer = setTimeout(() => setDismissed(refusal.id), SHOWN_FOR);
    return () => clearTimeout(timer);
  }, [refusal]);
  return (
    <div role="status" className={styles.region}>
      {refusal && refusal.id !== dismissed && (
        <p className={styles.toast}>
          {refusal.reason.type === 'rule'
            ? t(`block.${refusal.reason.block}`)
            : t(`refusal.${refusal.reason.type}`)}
        </p>
      )}
    </div>
  );
}

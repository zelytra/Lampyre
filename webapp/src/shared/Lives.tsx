import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import styles from './Lives.module.css';

/** What an explorer has left, out of what they came with. */
export function Lives({ breath, max }: { breath: number; max: number }) {
  const { t } = useTranslation();
  return (
    <span className={styles.lives} role="img" aria-label={t('board.breath', { breath, max })}>
      {Array.from({ length: max }, (_, index) => (
        <Icon key={index} name="life" spent={index >= breath} />
      ))}
    </span>
  );
}

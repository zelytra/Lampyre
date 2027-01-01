import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Explorer } from '../../protocol/Explorer';
import type { Outcome } from '../../protocol/Outcome';
import { Button } from '../../shared/Button';
import { useNameList } from '../../shared/useNameList';
import styles from './EndScreen.module.css';
import { useExplorerName } from './useExplorerName';

interface EndScreenProps {
  outcome: Outcome;
  explorers: Explorer[];
  isHost: boolean;
  onAgain: () => void;
}

export function EndScreen({ outcome, explorers, isHost, onAgain }: EndScreenProps) {
  const { t } = useTranslation();
  const list = useNameList();
  const nameOf = useExplorerName({ explorers });
  const ending = outcome.type === 'victory' ? outcome.medal : 'defeat';
  return (
    <div className={styles.veil}>
      <section
        className={styles.card}
        data-ending={ending}
        role="alertdialog"
        aria-labelledby="ending"
      >
        {outcome.type === 'victory' && <span className={styles.medal} aria-hidden="true" />}
        <h2 id="ending">{t(`end.${ending}`)}</h2>
        <p>{t(`end.${ending}About`, { names: list(outcome.lost.map(nameOf)) })}</p>
        {isHost ? (
          <Button look="primary" onClick={onAgain}>
            {t('end.again')}
          </Button>
        ) : (
          <p className={styles.waiting}>{t('end.waiting')}</p>
        )}
        <Link to="/">{t('end.home')}</Link>
      </section>
    </div>
  );
}

import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Explorer } from '../../protocol/Explorer';
import type { Outcome } from '../../protocol/Outcome';
import { Button } from '../../shared/Button';
import { useNameList } from '../../shared/useNameList';
import styles from './EndScreen.module.css';

interface EndScreenProps {
  outcome: Outcome;
  explorers: Explorer[];
  isHost: boolean;
  onAgain: () => void;
}

export function EndScreen({ outcome, explorers, isHost, onAgain }: EndScreenProps) {
  const { t } = useTranslation();
  const list = useNameList();
  const lost = outcome.type === 'victory' ? outcome.lost : [];
  const names = explorers.filter(({ seat }) => lost.includes(seat)).map(({ name }) => name);
  const ending = outcome.type === 'defeat' ? outcome.cause : lost.length > 0 ? 'partial' : 'whole';
  return (
    <div className={styles.veil}>
      <section
        className={styles.card}
        data-won={outcome.type === 'victory'}
        role="alertdialog"
        aria-labelledby="ending"
      >
        <h2 id="ending">{t(`end.${ending}`)}</h2>
        <p>{t(`end.${ending}About${names.length > 1 ? '_many' : ''}`, { names: list(names) })}</p>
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

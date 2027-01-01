import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Explorer } from '../../protocol/Explorer';
import type { Outcome } from '../../protocol/Outcome';
import { Button } from '../../shared/Button';
import { RoleBadge } from '../../shared/RoleBadge';
import { useNameList } from '../../shared/useNameList';
import styles from './EndScreen.module.css';
import { Medal } from '../../shared/Medal';
import { useExplorerName } from './useExplorerName';

/** What an expedition can end with, from the best to the worst. */
const ENDINGS = ['gold', 'silver', 'bronze', 'lost'] as const;

interface EndScreenProps {
  outcome: Outcome;
  explorers: Explorer[];
  rounds: number;
  isHost: boolean;
  onAgain: () => void;
}

export function EndScreen({ outcome, explorers, rounds, isHost, onAgain }: EndScreenProps) {
  const { t } = useTranslation();
  const list = useNameList();
  const nameOf = useExplorerName({ explorers });
  const ending = outcome.type === 'victory' ? outcome.medal : 'lost';
  return (
    <div className={styles.veil}>
      <section
        className={styles.card}
        data-ending={ending}
        role="alertdialog"
        aria-labelledby="ending"
      >
        <Medal lit={ending !== 'lost'} className={styles.medal} />
        <header>
          <p className={styles.kind}>
            <strong>{t(`end.${outcome.type}`)}</strong>
            <span>{t('end.rounds', { count: rounds })}</span>
          </p>
          <h2 id="ending" className={styles.title}>
            {t(`end.${ending}.title`)}
          </h2>
          <p>{t(`end.${ending}.about`, { names: list(outcome.lost.map(nameOf)) })}</p>
        </header>

        <ol className={styles.steps} aria-label={t('end.steps')}>
          {ENDINGS.map((step) => (
            <li key={step} data-ending={step} aria-current={step === ending || undefined}>
              <strong>{t(`end.${step}.step`)}</strong>
              <span>{t(`end.${step}.takes`)}</span>
            </li>
          ))}
        </ol>

        <ul className={styles.crew} aria-label={t('end.crew')}>
          {explorers.map(({ seat, role }) => {
            const out = outcome.out.includes(seat);
            return (
              <li key={seat} data-out={out}>
                <RoleBadge role={role} />
                <span>
                  <strong>{nameOf(seat)}</strong>
                  <span>{t(out ? 'end.out' : 'end.left')}</span>
                </span>
              </li>
            );
          })}
        </ul>

        <footer>
          {isHost ? (
            <Button look="primary" onClick={onAgain}>
              {t('end.again')}
            </Button>
          ) : (
            <p className={styles.waiting}>{t('end.waiting')}</p>
          )}
          <Link to="/">{t('end.home')}</Link>
        </footer>
      </section>
    </div>
  );
}

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { skylightFound } from '../../game/selectors';
import type { GameView } from '../../protocol/GameView';
import styles from './StatusBar.module.css';

/** Cards left from which the team has to hurry out. */
const LATE = 4;

/** What the whole team shares: the goal and the time left. */
export function StatusBar({ view, children }: { view: GameView; children: ReactNode }) {
  const { t } = useTranslation();
  const figures = [
    { label: t('board.round'), value: view.turn.round },
    { label: t('board.exit'), value: t(skylightFound(view) ? 'board.found' : 'board.hidden') },
    { label: t('board.cards'), value: view.cardsLeft, urgent: view.cardsLeft <= LATE },
  ];
  if (view.explorers.some(({ role }) => role === 'timberer')) {
    figures.push({ label: t('board.charges'), value: view.charges });
  }
  return (
    <header className={styles.bar}>
      <dl className={styles.figures}>
        {figures.map(({ label, value, urgent }) => (
          <div key={label} data-urgent={urgent ?? false}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.tools}>{children}</div>
    </header>
  );
}

import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { skylightFound } from '../../game/selectors';
import type { GameView } from '../../protocol/GameView';
import type { Role } from '../../protocol/Role';
import { Icon } from '../../shared/Icon';
import type { IconName } from '../../shared/icons';
import styles from './StatusBar.module.css';

/** Cards left from which the team has to hurry out. */
const LATE = 4;

interface Figure {
  icon: IconName;
  label: string;
  value: string | number;
  urgent?: boolean;
}

/** What the whole team shares: the goal and the time left. */
export function StatusBar({ view, children }: { view: GameView; children: ReactNode }) {
  const { t } = useTranslation();
  const found = skylightFound(view) ? 'board.found' : 'board.hidden';
  const figures: Figure[] = [
    { icon: 'round', label: t('board.round'), value: view.turn.round },
    { icon: 'exit', label: t('board.exit'), value: t(found) },
    {
      icon: 'cards',
      label: t('board.cards'),
      value: view.cardsLeft,
      urgent: view.cardsLeft <= LATE,
    },
  ];
  const has = (role: Role) => view.explorers.some((explorer) => explorer.role === role);
  if (has('engineer')) {
    figures.push({ icon: 'charge', label: t('board.charges'), value: view.charges });
  }
  if (has('scout')) {
    figures.push({ icon: 'redraw', label: t('board.redraws'), value: view.redraws });
  }
  return (
    <header className={styles.bar}>
      <dl className={styles.figures}>
        {figures.map(({ icon, label, value, urgent }) => (
          <div key={label} data-urgent={urgent ?? false}>
            <dt>{label}</dt>
            <dd>
              <Icon name={icon} /> {value}
            </dd>
          </div>
        ))}
      </dl>
      <div className={styles.tools}>{children}</div>
    </header>
  );
}

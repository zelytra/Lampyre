import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GameView } from '../../protocol/GameView';
import styles from './StatusBar.module.css';

/** What the whole team shares: the goal, the time left and the reserves. */
export function StatusBar({ view, children }: { view: GameView; children: ReactNode }) {
  const { t } = useTranslation();
  const found = view.tiles.some(({ feature }) => feature === 'skylight');
  const lastVigil = view.vigil === view.vigils;
  const figures = [
    { label: t('board.exit'), value: t(found ? 'board.found' : 'board.hidden') },
    {
      label: t('board.vigil'),
      value: t('board.outOf', { value: view.vigil, total: view.vigils }),
      urgent: lastVigil,
    },
    { label: t('board.echoes'), value: view.echoesLeft, urgent: lastVigil && view.echoesLeft <= 6 },
    { label: t('board.oil'), value: view.oil },
    { label: t('board.lanterns'), value: view.lanterns },
  ];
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

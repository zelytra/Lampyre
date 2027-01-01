import { useTranslation } from 'react-i18next';
import type { Cue } from '../../game/store';
import type { Event } from '../../protocol/Event';
import type { GameView } from '../../protocol/GameView';
import styles from './Side.module.css';

/** Told by the board or by another line already. */
const SILENT: ReadonlySet<Event['type']> = new Set(['tileDrawn', 'ended']);
const LINES = 12;

export function Journal({ entries, view }: { entries: Cue[]; view: GameView }) {
  const { t } = useTranslation();
  const tell = (event: Event) =>
    t(`journal.${event.type}`, {
      name: 'seat' in event && view.explorers.find(({ seat }) => seat === event.seat)?.name,
      echo: 'echo' in event && t(`echo.${event.echo}.name`),
      feature: 'tile' in event && t(`feature.${event.tile.feature}.name`),
      vigil: 'vigil' in event && event.vigil,
    });
  return (
    <section aria-labelledby="journal">
      <h2 id="journal">{t('board.journal')}</h2>
      <ol className={styles.journal} role="log">
        {entries
          .filter(({ event }) => !SILENT.has(event.type))
          .slice(-LINES)
          .map(({ id, event }) => (
            <li key={id} data-turn={event.type === 'turnStarted'}>
              {tell(event)}
            </li>
          ))}
      </ol>
    </section>
  );
}

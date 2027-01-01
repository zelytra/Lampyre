import { useTranslation } from 'react-i18next';
import type { Cue } from '../../game/store';
import type { Event } from '../../protocol/Event';
import type { GameView } from '../../protocol/GameView';
import styles from './Side.module.css';
import { useExplorerName } from './useExplorerName';

/** Told by the board or by another line already. */
const SILENT: ReadonlySet<Event['type']> = new Set(['tileDrawn', 'orderOver', 'ended']);
const LINES = 12;

export function Journal({ entries, view }: { entries: Cue[]; view: GameView }) {
  const { t } = useTranslation();
  const nameOf = useExplorerName(view);
  const tell = (event: Event) => {
    const room = 'tile' in event ? event.tile : 'room' in event ? event.room : null;
    const line =
      event.type === 'rolled' ? (event.passed ? 'rolledPassed' : 'rolledFailed') : event.type;
    return t(`journal.${line}`, {
      name: 'seat' in event && nameOf(event.seat),
      cause: 'cause' in event && t(`cause.${event.cause}`),
      die: 'die' in event && event.die,
      echo: 'card' in event && t(`echo.${event.card.echo}.name`),
      feature: room && t(`feature.${room.feature}.name`),
      round: 'round' in event && event.round,
    });
  };
  return (
    <section aria-labelledby="journal">
      <h2 id="journal" className={styles.heading}>
        {t('board.journal')}
      </h2>
      <ol className={styles.journal} role="log">
        {entries
          .filter(({ event }) => !SILENT.has(event.type))
          .slice(-LINES)
          .map(({ id, event }) => (
            <li key={id} data-turn={event.type === 'roundStarted'}>
              {tell(event)}
            </li>
          ))}
      </ol>
    </section>
  );
}

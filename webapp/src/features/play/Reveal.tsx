import { useTranslation } from 'react-i18next';
import type { Cue } from '../../game/store';
import type { GameView } from '../../protocol/GameView';
import { DieRoll } from '../../shared/Die';
import styles from './Reveal.module.css';
import { useExplorerName } from './useExplorerName';

/** What has to be seen by everybody before the game goes on, over the board: rounds and rolls. */
export function Reveal({ view, cue }: { view: GameView; cue: Cue | null }) {
  const { t } = useTranslation();
  const nameOf = useExplorerName(view);
  const event = cue?.event;
  switch (event?.type) {
    case 'roundStarted':
      return (
        <div key={cue?.id} className={styles.reveal} role="status">
          <strong className={styles.round}>{t('turn.round', { round: event.round })}</strong>
        </div>
      );
    case 'rolled':
      return (
        <div key={cue?.id} className={styles.reveal} role="status" data-passed={event.passed}>
          <p>{nameOf(event.seat)}</p>
          <p className={styles.why}>{t(`die.${event.test}`)}</p>
          <DieRoll face={event.die} label={t('die.face', { die: event.die })} />
          <strong className={styles.result}>{t(event.passed ? 'die.passed' : 'die.failed')}</strong>
        </div>
      );
    case 'rumbled':
      return (
        <div key={cue?.id} className={styles.reveal} role="status" data-passed={false}>
          <p>{t('echo.caveIn.name')}</p>
          <DieRoll face={event.die} label={t('die.face', { die: event.die })} />
          <strong className={styles.result}>{t('die.rumbled')}</strong>
        </div>
      );
    default:
      return null;
  }
}

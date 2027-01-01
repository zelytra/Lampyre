import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { cellKey, sameCell, sideTowards } from '../../game/grid';
import type { Action } from '../../protocol/Action';
import type { Cell } from '../../protocol/Cell';
import type { Pending } from '../../protocol/Pending';
import { Button } from '../../shared/Button';
import { Breaks } from './Breaks';
import styles from './RoomPanel.module.css';
import type { RoomChoice } from './useRoomChoice';

interface RoomPanelProps {
  pending: Pending;
  /** Where the explorer who draws stands. */
  from: Cell;
  choice: RoomChoice;
  playable: boolean;
  player: string;
  onPlace: (action: Action) => void;
}

export function RoomPanel({ pending, from, choice, playable, player, onPlace }: RoomPanelProps) {
  const { t } = useTranslation();
  const { turn, at, spots, action } = choice;
  const { feature, breaks } = (pending.offers[choice.offer] ?? pending.offers[0]).room;

  useEffect(() => {
    if (!playable) return;
    const onKey = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowLeft') turn(-1);
      if (key === 'ArrowRight') turn(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [playable, turn]);

  return (
    <section className={styles.panel} aria-labelledby="room">
      <h2 id="room">{t('room.title', { feature: t(`feature.${feature}.name`) })}</h2>
      <p>
        {t(`feature.${feature}.about`)} <Breaks faces={breaks} />
      </p>
      {playable ? (
        <>
          <p className={styles.hint}>{t('room.hint')}</p>
          {spots.length > 1 && (
            <div className={styles.spots} role="group" aria-label={t('room.where')}>
              {spots.map((spot) => (
                <button
                  key={cellKey(spot)}
                  type="button"
                  aria-pressed={at !== null && sameCell(spot, at)}
                  onClick={() => choice.moveTo(spot)}
                >
                  {t(`side.${sideTowards(from, spot)}`)}
                </button>
              ))}
            </div>
          )}
          <div className={styles.turns}>
            <Button onClick={() => turn(-1)}>{t('room.left')}</Button>
            <Button onClick={() => turn(1)}>{t('room.right')}</Button>
          </div>
          {pending.offers.length > 1 && <Button onClick={choice.swap}>{t('room.other')}</Button>}
          <Button look="primary" onClick={() => action && onPlace(action)}>
            {t(pending.enter ? 'room.placeAndEnter' : 'room.place')}
          </Button>
        </>
      ) : (
        <p className={styles.hint}>{t('room.watching', { name: player })}</p>
      )}
    </section>
  );
}

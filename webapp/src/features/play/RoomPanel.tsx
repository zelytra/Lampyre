import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { cellKey, sameCell, sideTowards } from '../../game/grid';
import type { Action } from '../../protocol/Action';
import type { ActionOption } from '../../protocol/ActionOption';
import type { Cell } from '../../protocol/Cell';
import type { Pending } from '../../protocol/Pending';
import { Button } from '../../shared/Button';
import { Marked } from '../../shared/Marked';
import { PrintedRoom } from '../../shared/PrintedRoom';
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
  /** Throwing the room back for another one, for whoever can. */
  redraw: ActionOption | undefined;
  redraws: number;
  /** The room is one the scout had better throw back. */
  refuse: boolean;
  onAct: (action: Action) => void;
}

export function RoomPanel(props: RoomPanelProps) {
  const { pending, from, choice, playable, player, redraw, redraws, refuse, onAct } = props;
  const { t } = useTranslation();
  const { turn, at, spots, action } = choice;
  const { feature, breaks, openings } = (pending.offers[choice.offer] ?? pending.offers[0]).room;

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
      <div className={styles.found}>
        {/* Turned as it is held over the board. */}
        <div className={styles.print} style={{ rotate: `${choice.turns * 90}deg` }}>
          <PrintedRoom
            feature={feature}
            openings={openings}
            slope={feature === 'ledge' || feature === 'slide' ? 0 : null}
            breaks={breaks}
            seed={openings * 31 + choice.offer}
          />
        </div>
        <h2 id="room">{t('room.title', { feature: t(`feature.${feature}.name`) })}</h2>
        <p>
          <Marked>{t(`feature.${feature}.about`)}</Marked> <Breaks faces={breaks} />
        </p>
      </div>
      {playable ? (
        <>
          {refuse && <p className={styles.hint}>{t('advice.drawAgain')}</p>}
          {!refuse && !choice.fixed && <p className={styles.hint}>{t('room.hint')}</p>}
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
          {choice.fixed ? (
            <p>{t('room.oneWay')}</p>
          ) : (
            <div className={styles.turns}>
              <Button onClick={() => turn(-1)}>{t('room.left')}</Button>
              <Button onClick={() => turn(1)}>{t('room.right')}</Button>
            </div>
          )}
          {pending.offers.length > 1 && <Button onClick={choice.swap}>{t('room.other')}</Button>}
          {redraw && (
            <Button
              look={refuse ? 'primary' : 'plain'}
              disabled={redraw.blocked !== null}
              onClick={() => onAct(redraw.action)}
            >
              {redraw.blocked ? t(`block.${redraw.blocked}`) : t('room.redraw', { count: redraws })}
            </Button>
          )}
          <Button look={refuse ? 'plain' : 'primary'} onClick={() => action && onAct(action)}>
            {t(pending.enter ? 'room.placeAndEnter' : 'room.place')}
          </Button>
        </>
      ) : (
        <p className={styles.hint}>{t('room.watching', { name: player })}</p>
      )}
    </section>
  );
}

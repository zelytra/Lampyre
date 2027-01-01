import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { artOf } from '../../art/art';
import type { Cue } from '../../game/store';
import type { GameView } from '../../protocol/GameView';
import styles from './EchoCard.module.css';
import { EchoDrawing } from './EchoDrawing';

interface EchoCardProps {
  view: GameView;
  cue: Cue | null;
  journal: Cue[];
}

/**
 * The deck of the pit. At the end of a turn a card is drawn and turned over in the middle of the
 * board, then it stays on the deck until the next one: everybody knows what is going on.
 */
export function EchoCard({ view, cue, journal }: EchoCardProps) {
  const { t } = useTranslation();
  const draw = journal.findLast(({ event }) => event.type === 'echoDrawn')?.id ?? 0;
  const [readDraw, setReadDraw] = useState<number | null>(null);
  const { echo } = view;
  const reading = readDraw === draw;
  const stage = cue?.event.type === 'echoDrawn' ? 'drawn' : reading ? 'read' : 'kept';
  const art = echo && artOf(`echo/${echo}`);

  return (
    <div className={styles.layer}>
      <span className={styles.deck} aria-hidden="true" />
      {echo && (
        <button
          key={draw}
          type="button"
          className={styles.card}
          data-echo={echo}
          data-stage={stage}
          aria-label={t('board.card', { echo: t(`echo.${echo}.name`) })}
          aria-describedby="echo-about"
          onClick={() => setReadDraw(reading ? null : draw)}
        >
          <span className={styles.faces}>
            <span className={styles.front}>
              {art ? (
                <svg
                  viewBox="0 0 1 1"
                  preserveAspectRatio="xMidYMid slice"
                  className={styles.picture}
                  aria-hidden="true"
                >
                  <image href={art} width="1" height="1" />
                </svg>
              ) : (
                <EchoDrawing echo={echo} className={styles.picture} />
              )}
              <strong>{t(`echo.${echo}.name`)}</strong>
              <span className={styles.about}>{t(`echo.${echo}.about`)}</span>
            </span>
            <span className={styles.back} />
          </span>
        </button>
      )}
      <p id="echo-about" role="status" className={styles.said}>
        {echo && `${t(`echo.${echo}.name`)}. ${t(`echo.${echo}.about`)}`}
      </p>
    </div>
  );
}

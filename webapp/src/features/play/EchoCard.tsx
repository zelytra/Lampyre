import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { artOf } from '../../art/art';
import type { Cue } from '../../game/store';
import type { Echo } from '../../protocol/Echo';
import type { GameView } from '../../protocol/GameView';
import { CaveArt } from '../../shared/CaveArt';
import { Marked } from '../../shared/Marked';
import { spoken } from '../../shared/marks';
import type { Hover } from '../../shared/useGlance';
import styles from './EchoCard.module.css';
import { EchoDrawing } from './EchoDrawing';

/** The light at the end of each picture. */
const TINT: Record<Echo, string> = {
  tremor: '#c46a3c',
  flood: '#2b9ccc',
  spores: '#5cb82e',
  caveIn: '#8f8a7c',
  prowl: '#c23a30',
  dark: '#3b5aa8',
};
const CAVES = Object.keys(TINT);

interface EchoCardProps {
  view: GameView;
  cue: Cue | null;
  /** What the mouse does on the card. */
  hover?: Hover;
  /** What lies by the deck. */
  children?: ReactNode;
}

/**
 * The deck of the pit. At the end of a round a card is drawn and turned over in the middle of the
 * board, then it stays on the deck until the next one: everybody knows what is going on.
 */
export function EchoCard({ view, cue, hover, children }: EchoCardProps) {
  const { t } = useTranslation();
  /** The cue of the last draw: another card is another element, and is turned over. */
  const [draw, setDraw] = useState(0);
  const [readDraw, setReadDraw] = useState<number | null>(null);
  const drawing = cue?.event.type === 'echoDrawn';
  if (drawing && cue.id !== draw) setDraw(cue.id);
  const reading = readDraw === draw;
  const stage = drawing ? 'drawn' : reading ? 'read' : 'kept';
  const echo = view.card?.echo;
  const art = echo && artOf(`echo/${echo}`);
  const about = echo && [t(`echo.${echo}.about`), view.card?.twice && t('board.twice')];
  const told = about ? about.filter(Boolean).join(' ') : '';

  return (
    <div className={styles.layer}>
      <span className={styles.deck} aria-hidden="true" />
      {children}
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
          {...(stage === 'kept' && hover)}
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
                <>
                  <CaveArt
                    tint={TINT[echo]}
                    seed={CAVES.indexOf(echo) + 11}
                    className={styles.cave}
                  />
                  <EchoDrawing echo={echo} className={styles.sign} />
                </>
              )}
              <strong className={styles.name}>{t(`echo.${echo}.name`)}</strong>
              <span className={styles.about}>
                <Marked>{told}</Marked>
              </span>
              {view.card?.twice && <span className={styles.twice}>{t('board.double')}</span>}
            </span>
            <span className={styles.back} />
          </span>
        </button>
      )}
      <p id="echo-about" role="status" className={styles.said}>
        {echo && `${t(`echo.${echo}.name`)}. ${spoken(told, t)}`}
      </p>
    </div>
  );
}

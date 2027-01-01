import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { prefersReducedMotion } from '../../game/store';
import { GUIDE } from '../../i18n/guide';
import { Button } from '../Button';
import { Dialog } from '../Dialog';
import { Marked } from '../Marked';
import { Stage } from '../stage/Stage';
import { Reel, usePlayed } from '../stage/usePlayed';
import styles from './Guide.module.css';
import { Reference } from './Reference';
import { CHAPTERS, type Step, STEPS } from './steps';

/** The mark of a line, lit while the picture shows what it says. */
function Beat({ number, from, to, scene }: BeatProps) {
  const { last, still } = scene;
  const lit = usePlayed<HTMLSpanElement>(
    [
      { offset: 0, opacity: from === 0 ? 1 : 0 },
      { offset: from / last, opacity: from === 0 ? 1 : 0 },
      { offset: Math.min((from + 160) / last, 1), opacity: 1 },
      { offset: to / last, opacity: 1 },
      { offset: Math.min((to + 160) / last, 1), opacity: 0 },
      { offset: 1, opacity: 0 },
    ],
    last,
    still,
  );
  return (
    <span className={styles.beat} aria-hidden="true">
      {number}
      <span ref={lit} className={styles.lit}>
        {number}
      </span>
    </span>
  );
}

interface BeatProps {
  number: number;
  from: number;
  to: number;
  scene: Step['scene'];
}

function Page({ step, first }: { step: Step; first: boolean }) {
  const { t } = useTranslation(GUIDE);
  const { id, beats, scene } = step;
  const [reel] = useState(() => new Set<Animation>());
  const [paused, setPaused] = useState(prefersReducedMotion);
  const ends = [...beats.slice(1), scene.last];

  const toggle = () => {
    for (const each of reel)
      if (paused) each.play();
      else each.pause();
    setPaused(!paused);
  };
  const review = (index: number) => {
    const from = beats[index];
    // Who wants no motion is shown the line once it has happened, standing still.
    const still = paused && prefersReducedMotion();
    for (const each of reel) {
      each.currentTime = still ? from + (ends[index] - from) * 0.7 : from;
      if (!still) each.play();
    }
    if (!still) setPaused(false);
  };

  return (
    <Reel value={reel}>
      <div className={styles.picture}>
        <Stage scene={scene} name={id} />
        {/* The whole picture is the button, as on any film. */}
        <button
          type="button"
          className={styles.pause}
          data-paused={paused}
          aria-label={t(paused ? 'play' : 'pause')}
          title={t(paused ? 'play' : 'pause')}
          onClick={toggle}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={paused ? 'M7 4.5l12.5 7.5L7 19.5z' : 'M6.5 5h4v14h-4zM13.5 5h4v14h-4z'} />
          </svg>
        </button>
      </div>
      <h3 className={styles.title}>{t(`steps.${id}.title`)}</h3>
      <ol className={styles.lines}>
        {beats.map((from, index) => (
          <li key={from}>
            <button type="button" onClick={() => review(index)}>
              <Beat number={index + 1} from={from} to={ends[index]} scene={scene} />
              <span className={styles.words}>
                <Marked>{t(`steps.${id}.lines.${index}`)}</Marked>
              </span>
            </button>
          </li>
        ))}
      </ol>
      {first && <p className={styles.hint}>{t('review')}</p>}
    </Reel>
  );
}

/** How the game is played, one animated page at a time, and the cheat sheet of all there is in it. */
export function Guide({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(GUIDE);
  const [at, setAt] = useState(0);
  const [reference, setReference] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const contents = useRef<HTMLElement>(null);
  const step = STEPS[at];
  const last = at === STEPS.length - 1;

  const go = (to: number) => {
    setReference(false);
    setAt(Math.min(Math.max(to, 0), STEPS.length - 1));
  };
  // A page is read from its top, wherever the last one was scrolled to.
  useEffect(() => {
    if (page.current) page.current.scrollTop = 0;
    contents.current
      ?.querySelector('[aria-expanded=true]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [at, reference]);

  const turn = ({ key }: KeyboardEvent) => {
    if (reference) return;
    if (key === 'ArrowRight') go(at + 1);
    if (key === 'ArrowLeft') go(at - 1);
  };

  return (
    <Dialog title={t('title')} onClose={onClose} onKeyDown={turn}>
      <div className={styles.guide}>
        <nav ref={contents} className={styles.contents} aria-label={t('contents')}>
          <ul>
            {CHAPTERS.map((chapter) => {
              const open = !reference && step.chapter === chapter;
              return (
                <li key={chapter}>
                  <button
                    type="button"
                    className={styles.chapter}
                    aria-expanded={open}
                    onClick={() => go(STEPS.findIndex((each) => each.chapter === chapter))}
                  >
                    {t(`chapters.${chapter}`)}
                  </button>
                  {open && (
                    <ol className={styles.steps}>
                      {STEPS.map(
                        (each, index) =>
                          each.chapter === chapter && (
                            <li key={each.id}>
                              <button
                                type="button"
                                aria-current={index === at ? 'step' : undefined}
                                onClick={() => go(index)}
                              >
                                {t(`steps.${each.id}.title`)}
                              </button>
                            </li>
                          ),
                      )}
                    </ol>
                  )}
                </li>
              );
            })}
            <li>
              <button
                type="button"
                className={styles.chapter}
                aria-expanded={reference}
                onClick={() => setReference(true)}
              >
                {t('reference')}
              </button>
            </li>
          </ul>
        </nav>
        <div ref={page} className={styles.page} aria-live="polite">
          {reference ? <Reference /> : <Page key={step.id} step={step} first={at === 0} />}
        </div>
        {!reference && (
          <footer className={styles.footer}>
            {at > 0 && <Button onClick={() => go(at - 1)}>{t('previous')}</Button>}
            <p className={styles.count}>{t('count', { step: at + 1, total: STEPS.length })}</p>
            <Button look="primary" onClick={() => (last ? onClose() : go(at + 1))}>
              {t(last ? 'done' : 'next')}
            </Button>
            <span
              className={styles.progress}
              style={{ scale: `${(at + 1) / STEPS.length} 1` }}
              aria-hidden="true"
            />
          </footer>
        )}
      </div>
    </Dialog>
  );
}

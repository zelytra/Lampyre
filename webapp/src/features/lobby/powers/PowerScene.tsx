import { type CSSProperties, useEffect, useRef } from 'react';
import { prefersReducedMotion } from '../../../game/store';
import type { Role } from '../../../protocol/Role';
import { randomFrom } from '../../../scene/layout';
import { PAINT } from '../../../scene/palette';
import { printHole, printRope } from '../../../scene/survey';
import { DieFace } from '../../../shared/Die';
import { Icon } from '../../../shared/Icon';
import { Pawn } from '../../../shared/Pawn';
import { PrintedRoom } from '../../../shared/PrintedRoom';
import { Prowler } from '../../../shared/Prowler';
import { TRADE } from '../../../shared/trades';
import styles from './PowerScene.module.css';
import { type Actor, type Look, SCENES } from './scenes';
import { framesOf, LEAN, poseOf } from './stage';

/** Plays `frames` again and again. Who wants no motion sees the moment that tells the most. */
function usePlayed(frames: Keyframe[], last: number, still: number) {
  const piece = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The tests have no animations.
    if (!piece.current || !('animate' in piece.current)) return;
    const playing = piece.current.animate(frames, { duration: last, iterations: Infinity });
    if (prefersReducedMotion()) {
      playing.pause();
      playing.currentTime = still;
    }
    return () => playing.cancel();
    // A scene never changes: another one is another component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return piece;
}

/** The edge of a puddle, as the token of the board has it. */
const puddle = (radius: number) =>
  `M${Array.from({ length: 48 }, (_, index) => {
    const angle = (index / 48) * Math.PI * 2;
    const far = radius * (1 + 0.045 * Math.sin(angle * 5 + 1) + 0.03 * Math.sin(angle * 9));
    return `${(Math.cos(angle) * far).toFixed(1)} ${(Math.sin(angle) * far).toFixed(1)}`;
  }).join('L')}Z`;

const STONES = (() => {
  const random = randomFrom(7);
  return Array.from({ length: 24 }, (_, index) => {
    const far = 40 * Math.sqrt((index + 0.5) / 24);
    const [x, y] = [Math.cos(index * 2.4) * far, Math.sin(index * 2.4) * far];
    const size = 9 + random() * 4;
    const corners = Array.from({ length: 6 }, (_, corner) => {
      const angle = (corner / 6) * Math.PI * 2 + random() * 0.5;
      return `${(x + Math.cos(angle) * size).toFixed(1)} ${(y + Math.sin(angle) * size).toFixed(1)}`;
    });
    return { line: `M${corners.join('L')}Z`, light: random() };
  });
})();

function Token({ token }: { token: 'flood' | 'rubble' }) {
  return (
    <svg viewBox="-50 -50 100 100" className={styles.token} aria-hidden="true">
      {token === 'flood'
        ? [47, 35, 25, 13].map((radius, index) => (
            <path
              key={radius}
              d={puddle(radius)}
              fill={index % 2 ? PAINT.rings : PAINT.flood}
              stroke="#0e3a5c"
              strokeWidth={index ? 0 : 2}
            />
          ))
        : STONES.map(({ line, light }) => (
            <path
              key={line}
              d={line}
              fill={`color-mix(in srgb, ${PAINT.rock} ${Math.round(55 + light * 45)}%, #10222f)`}
              stroke="#071722"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          ))}
    </svg>
  );
}

const SHARP = 192;

function Slip({ slip }: { slip: 'rope' | 'breach' }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const pen = canvas.current?.getContext('2d');
    if (!pen) return;
    if (slip === 'rope') printRope(pen, SHARP, 'ledge');
    else printHole(pen, SHARP);
  }, [slip]);
  return <canvas ref={canvas} width={SHARP} height={SHARP} className={styles.slip} />;
}

/** What a piece looks like. Its foot, or its middle when it lies flat, is where it stands. */
function Piece({ look }: { look: Look }) {
  if ('pawn' in look) return <Pawn role={look.pawn} className={styles.pawn} />;
  if ('prowler' in look)
    return (
      <span className={styles.prowler}>
        <Prowler />
      </span>
    );
  if ('room' in look) return <PrintedRoom {...look.room} seed={9} className={styles.tile} />;
  if ('slip' in look) return <Slip slip={look.slip} />;
  if ('token' in look) return <Token token={look.token} />;
  if ('die' in look)
    return (
      <span className={styles.die}>
        <DieFace face={look.die} />
      </span>
    );
  if ('mark' in look) return <span className={styles[look.mark]} />;
  if ('trade' in look)
    return (
      <span className={styles.sign} data-tone="plain">
        <svg viewBox="0 0 24 24" className={styles.trade}>
          <path d={TRADE[look.trade]} />
        </svg>
      </span>
    );
  const { sign, tone, count } = look;
  return (
    <span className={styles.sign} data-tone={tone}>
      {count !== undefined && { bad: '−', good: '+', plain: '', kept: '', none: '' }[tone] + count}
      <Icon name={sign} />
      {tone === 'kept' && (
        <svg viewBox="0 0 16 16" className={styles.tick}>
          <path d="M3 8.5l3.5 3.5L13 4.5" />
        </svg>
      )}
    </span>
  );
}

function Played({ actor, last, still }: { actor: Actor; last: number; still: number }) {
  const { look, from = {}, moves = [] } = actor;
  const piece = usePlayed(framesOf(from, moves, last), last, still);
  return (
    <div ref={piece} className={styles.piece} style={poseOf(from)}>
      <Piece look={look} />
    </div>
  );
}

interface PowerSceneProps {
  role: Role;
  power: 'first' | 'second';
}

/** A power played on a few rooms of the board, over and over. The words beside it say the same. */
export function PowerScene({ role, power }: PowerSceneProps) {
  const { rooms, wide = 3.1, actors, last, still } = SCENES[role][power];
  const fade = 220 / last;
  const stage = usePlayed(
    [
      { offset: 0, opacity: 0 },
      { offset: fade, opacity: 1 },
      { offset: 1 - fade, opacity: 1 },
      { offset: 1, opacity: 0 },
    ],
    last,
    still,
  );
  return (
    <div className={styles.picture} data-scene={power} aria-hidden="true">
      <div
        ref={stage}
        className={styles.stage}
        style={{ '--tile': `${(97 / wide).toFixed(2)}cqw` } as CSSProperties}
      >
        <div className={styles.table} style={{ transform: `rotateX(${LEAN}deg)` }}>
          {rooms.map(({ x, print }, index) => (
            <div key={x} className={styles.piece} style={poseOf({ x, up: 0 })}>
              <PrintedRoom {...print} seed={index + 4} className={styles.tile} />
            </div>
          ))}
          {actors.map((actor, index) => (
            <Played key={index} actor={actor} last={last} still={still} />
          ))}
        </div>
      </div>
    </div>
  );
}

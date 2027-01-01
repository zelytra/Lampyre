import { type CSSProperties, useEffect, useRef } from 'react';
import { randomFrom } from '../../scene/layout';
import { MARK, PAINT } from '../../scene/palette';
import { printHole, printRope } from '../../scene/survey';
import { DieFace } from '../Die';
import { EchoDrawing } from '../EchoDrawing';
import { ECHO_TINT } from '../echoTint';
import { Icon } from '../Icon';
import { Medal } from '../Medal';
import { Pawn } from '../Pawn';
import { PrintedRoom } from '../PrintedRoom';
import { Prowler } from '../Prowler';
import { TRADE } from '../trades';
import type { Actor, Look, Scene } from './actors';
import styles from './Stage.module.css';
import { framesOf, LEAN, poseOf, viewOf } from './stage';
import { usePlayed } from './usePlayed';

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

/** The same puffs as the cloud of the board. */
const PUFFS = [
  [-26, 5, 20],
  [31, 9, 16],
  [-17, 20, 16],
  [18, -8, 21],
  [-8, -14, 24],
  [3, 12, 23],
];

function Token({ token }: { token: 'flood' | 'rubble' | 'gas' }) {
  if (token === 'gas')
    return (
      <svg viewBox="-50 -50 100 100" className={styles.token} aria-hidden="true">
        {PUFFS.map(([x, y, far]) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r={far}
            fill={PAINT.fume}
            stroke={PAINT.gas}
            strokeWidth="2"
            opacity="0.9"
          />
        ))}
      </svg>
    );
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
  if ('frame' in look)
    return (
      <span
        className={styles.frame}
        style={{ '--paint': MARK[look.frame] } as CSSProperties}
        data-round={look.frame === 'danger'}
      />
    );
  if ('card' in look)
    return (
      <span
        className={styles.card}
        style={{ '--tint': ECHO_TINT[look.card] } as CSSProperties}
        data-twice={look.twice}
      >
        <EchoDrawing echo={look.card} />
      </span>
    );
  if ('medal' in look)
    return (
      <span className={styles.medal} data-medal={look.medal}>
        <Medal lit={look.medal !== 'lost'} />
      </span>
    );
  if ('cursor' in look)
    return (
      <svg viewBox="0 0 24 24" className={styles.cursor}>
        <path d="M5 2l14.5 11.5-6.3.7 3.6 7-3 1.5-3.5-7L5 20z" />
      </svg>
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

interface StageProps {
  scene: Scene;
  /** What the picture is of, for the styles around it. */
  name: string;
}

/** A moment of the game played on a little table, over and over. The words beside it say the same. */
export function Stage({ scene, name }: StageProps) {
  const { rooms, wide = 3.1, actors, view = [], last, still } = scene;
  const fade = 220 / last;
  // As wide as the picture, unless it is lower than a screen: nothing is cut at the top.
  const tile = `min(${(97 / wide).toFixed(2)}cqw, ${(172 / wide).toFixed(2)}cqh)`;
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
  const table = usePlayed(viewOf(view, last), last, still);
  return (
    <div className={styles.picture} data-scene={name} aria-hidden="true">
      <div ref={stage} className={styles.stage} style={{ '--tile': tile } as CSSProperties}>
        <div ref={table} className={styles.table} style={{ transform: `rotateX(${LEAN}deg)` }}>
          {rooms.map(({ x, y = 0, print }, index) => (
            <div key={`${x},${y}`} className={styles.piece} style={poseOf({ x, y, up: 0 })}>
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

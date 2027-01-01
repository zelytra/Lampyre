import { useId } from 'react';
import type { Role } from '../protocol/Role';
import { BRIM, HEAD, LAMP, PAWN_HEIGHT, PAWN_WIDTH, traceBody } from './profile';
import { ROLE_COLOR } from './roleColor';

const HIGH = 78;
const EDGE = 2;
/** How thick the wood shows, on the side away from the light. */
const THICK = 4;
const SCALE = (HIGH - 2 * EDGE) / PAWN_HEIGHT;
const WIDE = Math.ceil(PAWN_WIDTH * SCALE) + 2 * EDGE + THICK;

const across = (x: number) => ((WIDE - THICK) / 2 + x * SCALE).toFixed(1);
const down = (y: number) => (HIGH - EDGE - y * SCALE).toFixed(1);

/** The body and the head, in one line each. */
const OUTLINE = (() => {
  const line: string[] = [];
  traceBody({
    moveTo: (x, y) => line.push(`M${across(x)} ${down(y)}`),
    quadraticCurveTo: (cornerX, cornerY, x, y) =>
      line.push(`Q${across(cornerX)} ${down(cornerY)} ${across(x)} ${down(y)}`),
  });
  const radius = (HEAD.radius * SCALE).toFixed(1);
  const arc = `a${radius} ${radius} 0 1 1`;
  const wide = (2 * HEAD.radius * SCALE).toFixed(1);
  const head = `M${across(-HEAD.radius)} ${down(HEAD.high)}${arc} ${wide} 0${arc} -${wide} 0Z`;
  return `${line.join('')}Z${head}`;
})();

/** The brim of the helmet, seen a little from above. */
const PEAK = `M${across(-BRIM.radius)} ${down(BRIM.high)}Q${across(0)} ${down(BRIM.high - 0.085)} ${across(BRIM.radius)} ${down(BRIM.high)}Q${across(0)} ${down(BRIM.high + 0.03)} ${across(-BRIM.radius)} ${down(BRIM.high)}Z`;

/** A pawn of the board, drawn flat: the same little person for everybody, in the paint of the role. */
export function Pawn({ role, className }: { role: Role; className?: string }) {
  const light = useId();
  return (
    <svg viewBox={`0 0 ${WIDE} ${HIGH}`} className={className} aria-hidden="true">
      <linearGradient id={light} x2="0.75" y2="1">
        <stop offset="0.05" stopColor="#fff" stopOpacity="0.42" />
        <stop offset="0.45" stopColor="#fff" stopOpacity="0.06" />
        <stop offset="1" stopColor="#04101a" stopOpacity="0.38" />
      </linearGradient>
      <g stroke="#04101a" strokeWidth="2.6" strokeLinejoin="round">
        <path d={OUTLINE} transform={`translate(${THICK})`} />
        <path d={OUTLINE} />
      </g>
      <g fill={ROLE_COLOR[role]}>
        <path d={OUTLINE} transform={`translate(${THICK})`} />
        <path d={OUTLINE} transform={`translate(${THICK})`} fill="#04101a" opacity="0.5" />
        <path d={OUTLINE} />
      </g>
      <path d={OUTLINE} fill={`url(#${light})`} />
      <path
        d={PEAK}
        fill={ROLE_COLOR[role]}
        stroke="#04101a"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle
        cx={across(0)}
        cy={down(LAMP.high)}
        r={LAMP.radius * SCALE}
        fill="#fff6d6"
        stroke="#04101a"
        strokeWidth="1.4"
      />
    </svg>
  );
}

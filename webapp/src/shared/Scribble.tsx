import type { ReactNode } from 'react';
import { randomFrom } from '../scene/layout';

const STROKES = 30;

/** An oval filled in by hand, back and forth, with a dry brush. */
const PATH = (() => {
  const random = randomFrom(21);
  return Array.from({ length: STROKES }, (_, index) => {
    const y = 3 + (index / (STROKES - 1)) * 44;
    const half = Math.sqrt(Math.max(1 - ((y - 25) / 24) ** 2, 0)) * 27 + 3;
    const [left, right] = [half + random() * 5, half + random() * 5].map(Math.round);
    const lean = random() * 3;
    return `M${32 - left} ${(y + lean).toFixed(1)}L${32 + right} ${(y - lean).toFixed(1)}`;
  }).join('');
})();

/** A sign painted in white on a patch of black, in a box of 64 by 50. */
export function Scribble({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="-4 -2 72 54" className={className} aria-hidden="true">
      <path d={PATH} fill="none" stroke="var(--brush)" strokeLinecap="round" strokeWidth="2.6" />
      <g
        fill="none"
        stroke="#f3fbfe"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.6"
      >
        {children}
      </g>
    </svg>
  );
}

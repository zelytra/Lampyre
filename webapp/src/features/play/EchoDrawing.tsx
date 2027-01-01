import type { Echo } from '../../protocol/Echo';

/** Line drawings of our own, for the echoes that have no supplied picture. */
const LINES: Record<Echo, string[]> = {
  flood: [
    'M4 24c5-6 9-6 14 0s9 6 14 0 9-6 14 0 9 6 14 0',
    'M4 34c5-6 9-6 14 0s9 6 14 0 9-6 14 0 9 6 14 0',
    'M4 44c5-6 9-6 14 0s9 6 14 0 9-6 14 0 9 6 14 0',
    'M32 4v12m-5-5 5 5 5-5',
  ],
  tremor: ['M4 30h10l5-14 7 26 7-32 7 28 5-12h15', 'M10 46h8M28 47h10M48 46h8'],
  spores: [
    'M14 30c0-12 8-18 18-18s18 6 18 18z',
    'M27 30v14h10V30',
    'M10 10h.1M20 5h.1M44 4h.1M55 12h.1M6 21h.1M58 23h.1',
  ],
  prowl: [
    'M16 24c0-9 7-14 16-14s16 5 16 14c0 5-7 8-16 8s-16-3-16-8z',
    'M32 18a5 5 0 1 0 .1 0z',
    'M18 28 8 46M25 31l-4 15M39 31l4 15M46 28l10 18',
  ],
  caveIn: ['M4 10h56', 'M34 10l-7 9 8 6-9 8 5 11', 'M10 44l5-9 8 3 2 6z', 'M40 44l3-12 10 2 5 10z'],
  dark: [
    'M26 20h12l4 20H22z',
    'M28 20v-5a4 4 0 0 1 8 0v5',
    'M22 46h20',
    'M8 8l48 36',
    'M6 26h6M52 26h6',
  ],
};

export function EchoDrawing({ echo, className }: { echo: Echo; className?: string }) {
  return (
    <svg viewBox="0 0 64 50" className={className} aria-hidden="true">
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {LINES[echo].map((line) => (
          <path key={line} d={line} />
        ))}
      </g>
    </svg>
  );
}

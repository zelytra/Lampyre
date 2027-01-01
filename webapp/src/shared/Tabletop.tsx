import type { ReactNode } from 'react';
import type { Role } from '../protocol/Role';
import type { Print } from '../scene/survey';
import { Pawn } from './Pawn';
import { PrintedRoom } from './PrintedRoom';
import styles from './Tabletop.module.css';

interface Laid extends Partial<Print> {
  at: [column: number, row: number];
  feature: Print['feature'];
  /** East, south, west and north, as 1, 2, 4 and 8. */
  openings: number;
}

/** A game in progress, for the pages where nothing is played yet. */
const ROOMS: Laid[] = [
  { at: [0, 1], feature: 'lift', openings: 1 | 8 },
  { at: [0, 0], feature: 'gallery', openings: 1 | 2 },
  { at: [1, 0], feature: 'basin', openings: 4 | 1 },
  { at: [2, 0], feature: 'spores', openings: 4 | 2 },
  { at: [1, 1], feature: 'fault', openings: 4 | 1 | 2, breaks: [2, 5] },
  { at: [2, 1], feature: 'den', openings: 8 | 4 | 1 },
  { at: [3, 1], feature: 'ledge', openings: 4 | 2, slope: 1 },
  { at: [1, 2], feature: 'squeeze', openings: 8 | 2 },
  { at: [3, 2], feature: 'rough', openings: 8 | 4 },
  { at: [2, 2], feature: 'gallery', openings: 1 | 2 },
  { at: [1, 3], feature: 'slide', openings: 8 | 1, slope: 0 },
  { at: [2, 3], feature: 'skylight', openings: 4 | 8 },
];

const PAWNS: { role: Role; at: [column: number, row: number] }[] = [
  { role: 'climber', at: [0.3, 1.45] },
  { role: 'medic', at: [0.72, 1.6] },
  { role: 'geologist', at: [1.3, 1.4] },
  { role: 'scout', at: [1.5, 2.55] },
  { role: 'engineer', at: [3.5, 2.5] },
];

const place = ([column, row]: readonly number[]) => ({
  left: `${column * 25}%`,
  top: `${row * 25}%`,
});

function Prowler() {
  return (
    <svg viewBox="0 0 100 80" aria-hidden="true">
      <g fill="none" stroke="#0b0d11" strokeLinejoin="round" strokeWidth="5">
        <path d="M40 38L18 14L6 76M38 46L24 34L26 78M60 38L82 14L94 76M62 46L76 34L74 78" />
      </g>
      <ellipse cx="50" cy="44" rx="21" ry="17" fill="#14161b" stroke="#2f6682" />
      <circle cx="43" cy="46" r="3.6" fill="#ff4a34" />
      <circle cx="57" cy="46" r="3.6" fill="#ff4a34" />
    </svg>
  );
}

interface TabletopProps {
  /** `near` shows a game laid on the table, `far` leaves the cloth bare under a long page. */
  view?: 'near' | 'far';
  className?: string;
  children: ReactNode;
}

/** A page of the menus: cards and tiles lying on the cloth. */
export function Tabletop({ view = 'near', className = '', children }: TabletopProps) {
  return (
    <main className={`${styles.page} ${className}`} data-view={view}>
      {view === 'near' && (
        <div className={styles.scene} aria-hidden="true">
          <div className={styles.board}>
            {ROOMS.map(({ at, slope = null, breaks = null, ...room }, seed) => (
              <div key={at.join()} className={styles.tile} style={place(at)}>
                <PrintedRoom {...room} slope={slope} breaks={breaks} seed={seed + 3} />
              </div>
            ))}
            {PAWNS.map(({ role, at }) => (
              <div key={role} className={styles.pawn} style={place(at)}>
                <Pawn role={role} />
              </div>
            ))}
            <div className={styles.prowler} style={place([2.5, 1.55])}>
              <Prowler />
            </div>
          </div>
        </div>
      )}
      {children}
    </main>
  );
}

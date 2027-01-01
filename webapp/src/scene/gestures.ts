import { sameCell, tileAt } from '../game/grid';
import { activeExplorer } from '../game/selectors';
import type { Cell } from '../protocol/Cell';
import type { Event } from '../protocol/Event';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Prowler } from '../protocol/Prowler';
import type { Role } from '../protocol/Role';

/** The moves that the model of an explorer knows, by the names they have in Blender. */
export const MOVES = [
  'Idle',
  'Run',
  'Hidden',
  'Swim',
  'Down',
  'Taken',
  'Cheer',
  'Work',
  'Tend',
  'Signal',
  'Whistle',
  'Look',
  'Spy',
  'Dowse',
  'Reach',
  'Hurt',
  'Fall',
] as const;
export type Move = (typeof MOVES)[number];

/** How each of them looks into the unknown before a room is drawn. */
const LOOK: Record<Role, Move> = {
  lamplighter: 'Signal',
  surveyor: 'Spy',
  dowser: 'Dowse',
  timberer: 'Look',
  herbalist: 'Look',
  whistler: 'Look',
};

export interface Gesture {
  seat: number;
  move: Move;
  /** What they turn to, when it is in another room. */
  towards: Cell | null;
}

/** What an event makes somebody do, once. */
export function gestureOf(event: Event, view: GameView): Gesture | null {
  const active = activeExplorer(view);
  if (event.type === 'breathLost') return { seat: event.seat, move: 'Hurt', towards: null };
  if (!active) return null;
  const { seat, role } = active;
  switch (event.type) {
    case 'tileDrawn':
      return { seat, move: LOOK[role], towards: null };
    case 'tilePlaced':
      return { seat, move: 'Reach', towards: event.tile.pos };
    case 'cleared':
      return { seat, move: 'Work', towards: event.at };
    case 'roped':
      return { seat, move: 'Work', towards: null };
    case 'blasted':
      return { seat, move: 'Reach', towards: null };
    case 'breathGained':
      return { seat, move: 'Tend', towards: null };
    case 'prowlerDazed': {
      const prowler = view.prowlers.find(({ id }) => id === event.id);
      return { seat, move: 'Whistle', towards: prowler?.pos ?? null };
    }
    default:
      return null;
  }
}

/** What somebody does for as long as nothing else happens. */
export function restOf(explorer: Explorer, view: GameView, moving: boolean): Move {
  if (explorer.status === 'taken') return 'Taken';
  if (explorer.status === 'down') return 'Down';
  const flooded = tileAt(view.tiles, explorer.pos)?.flooded ?? false;
  if (moving) return flooded ? 'Swim' : 'Run';
  if (explorer.hidden) return 'Hidden';
  const won = view.outcome?.type === 'victory' && view.outcome.out.includes(explorer.seat);
  return won ? 'Cheer' : 'Idle';
}

/** The moves that the model of a prowler knows. */
export const PROWLER_MOVES = ['Idle', 'Walk', 'Dazed', 'Strike', 'Emerge', 'Leave'] as const;

/** What an event makes a prowler do, once. */
export function prowlerMoveOf(
  event: Event,
  { id, pos }: Prowler,
  explorers: Explorer[],
): (typeof PROWLER_MOVES)[number] | null {
  switch (event.type) {
    case 'prowlerSpawned':
      return event.prowler.id === id ? 'Emerge' : null;
    case 'prowlerLeft':
      return event.id === id ? 'Leave' : null;
    case 'breathLost': {
      const prey = explorers.find(({ seat }) => seat === event.seat);
      return event.cause === 'prowler' && prey && sameCell(prey.pos, pos) ? 'Strike' : null;
    }
    default:
      return null;
  }
}

/** Where to look from a room to another, as an angle around the vertical, or null on the spot. */
export const headingTo = (from: Cell, to: Cell | null) =>
  to && !sameCell(from, to) ? Math.atan2(to.x - from.x, to.y - from.y) : null;

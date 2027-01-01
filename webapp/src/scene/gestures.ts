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
  'Climb',
  'Slip',
  'Sidle',
  'Hidden',
  'Swim',
  'Down',
  'Taken',
  'Cheer',
  'Strike',
  'Drill',
  'Dig',
  'Rig',
  'Tend',
  'Light',
  'Tap',
  'Reel',
  'Look',
  'Emit',
  'Point',
  'Scan',
  'Read',
  'Dive',
  'Surface',
  'Blast',
  'Hurt',
  'Fall',
  'Rise',
] as const;
export type Move = (typeof MOVES)[number];

/** How each of them looks into the unknown before a room is drawn. */
const LOOK: Record<Role, Move> = {
  diver: 'Reel',
  scout: 'Scan',
  geologist: 'Tap',
  engineer: 'Look',
  climber: 'Look',
  medic: 'Light',
  bodyguard: 'Light',
  leader: 'Read',
};

/** Who clears rubble with a tool: the others use their hands. */
const CLEAR: Partial<Record<Role, Move>> = { geologist: 'Strike', engineer: 'Drill' };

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
    case 'tileRefused':
      return { seat, move: 'Look', towards: null };
    case 'ordered': {
      // The order comes from the leader: whoever got it is the one who acts from now on.
      const told = view.explorers.find((explorer) => explorer.seat === event.seat);
      return { seat: view.turn.seat, move: 'Point', towards: told?.pos ?? null };
    }
    case 'dived':
      return { seat, move: 'Dive', towards: null };
    case 'surfaced':
      return { seat, move: 'Surface', towards: null };
    case 'tilePlaced':
      return { seat, move: 'Point', towards: event.tile.pos };
    case 'cleared':
      return { seat, move: CLEAR[role] ?? 'Dig', towards: event.at };
    case 'roped':
      return { seat, move: 'Rig', towards: null };
    case 'blasted':
      return { seat, move: 'Blast', towards: null };
    case 'breathGained':
      return { seat, move: 'Tend', towards: null };
    case 'prowlerRepelled':
      return { seat, move: 'Emit', towards: event.at };
    default:
      return null;
  }
}

/** What somebody does for as long as nothing else happens. */
export function restOf(explorer: Explorer, view: GameView, moving: boolean): Move {
  if (explorer.status === 'taken') return 'Taken';
  if (explorer.status === 'down') return 'Down';
  if (explorer.status === 'diving') return 'Swim';
  const flooded = tileAt(view.tiles, explorer.pos)?.flooded ?? false;
  if (moving) return flooded ? 'Swim' : 'Run';
  if (explorer.hidden) return 'Hidden';
  const won = view.outcome?.type === 'victory' && view.outcome.out.includes(explorer.seat);
  return won ? 'Cheer' : 'Idle';
}

/** The moves that the model of a prowler knows. */
export const PROWLER_MOVES = ['Idle', 'Walk', 'Strike', 'Emerge', 'Leave'] as const;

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
    case 'prowlerRepelled':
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

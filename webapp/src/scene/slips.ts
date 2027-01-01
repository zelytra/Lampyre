import { isOpen, neighbour, opposite, SIDES } from '../game/grid';
import type { Cell } from '../protocol/Cell';
import type { Feature } from '../protocol/Feature';
import type { Tile } from '../protocol/Tile';

/** A small tile laid across the border of a room, for a way to the next one that was not there. */
export interface Slip {
  kind: 'rope' | 'breach';
  at: Cell;
  /** The side of `at` it lies on. A rope goes up that way. */
  dir: number;
  /** What a rope hangs on: its print goes on with the one of the room. */
  on?: Feature;
}

const [EAST, SOUTH] = SIDES;

/** A charge opens both rooms: the border between them is told by one of them only. */
function breach(at: Cell, dir: number): Slip {
  if (dir === EAST || dir === SOUTH) return { kind: 'breach', at, dir };
  return { kind: 'breach', at: neighbour(at, dir), dir: opposite(dir) };
}

export const slipKey = ({ kind, at, dir }: Slip) => `${kind}${at.x},${at.y},${dir}`;

export function slipsOf(tiles: readonly Tile[]): Slip[] {
  const slips = tiles.flatMap(({ pos, blasted, roped, slope, feature }) => {
    const laid = SIDES.filter((dir) => isOpen(blasted, dir)).map((dir) => breach(pos, dir));
    // One climbs the wall of a ledge the way it goes, and a slide the other way.
    if (roped && slope !== null)
      laid.push({
        kind: 'rope',
        at: pos,
        dir: feature === 'slide' ? opposite(slope) : slope,
        on: feature,
      });
    return laid;
  });
  return [...new Map(slips.map((slip) => [slipKey(slip), slip])).values()];
}

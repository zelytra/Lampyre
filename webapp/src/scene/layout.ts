import type { Cell } from '../protocol/Cell';
import type { Tile } from '../protocol/Tile';

/** From the centre of a room to the middle of its sides, and to its corners. */
export const APOTHEM = 1.1;
export const CORNER = APOTHEM * Math.SQRT2;
/** Height of the floor the explorers walk on. */
export const FLOOR = 0;

export type Point = [x: number, y: number, z: number];

export const toWorld = (cell: Cell, y = FLOOR): Point => [
  2 * APOTHEM * cell.x,
  y,
  2 * APOTHEM * cell.y,
];

/** Angle of a direction on the ground, from x towards z. */
export const angleOf = (dir: number) => (dir * Math.PI) / 2;

type Spot = [x: number, z: number];

/**
 * Spreads the explorers of one room around its centre, alone in the middle. With a prowler, they
 * are pushed back to the front of the room.
 */
export function standingSpot(index: number, total: number, hunted = false): Spot {
  const front = hunted ? 0.5 : 0;
  if (total <= 1) return [0, front];
  const angle = (index / total) * Math.PI * 2 + Math.PI / 6;
  const depth = hunted ? 0.35 : 0.5;
  return [Math.cos(angle) * (hunted ? 0.65 : 0.5), front + Math.sin(angle) * depth];
}

/** Prowlers stand side by side, at the back of the room when they have company. */
export function prowlerSpot(index: number, total: number, hunting: boolean): Spot {
  return [(index - (total - 1) / 2) * 0.62, hunting ? -0.45 : 0];
}

/** Moves a spot off the pit of a den and the chasm of a ledge, where their models have them. */
export function footing([x, z]: Spot, room?: Pick<Tile, 'feature' | 'slope'>): Spot {
  if (room?.feature === 'den') return [0.28 + x * 0.7, 0.3 + z * 0.6];
  if (room?.feature !== 'ledge') return [x, z];
  // Everyone keeps to the near side, as seen from the way it goes down.
  const angle = angleOf(room.slope ?? 0);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const ahead = (x * cos + z * sin) * 0.55 - 0.33;
  const aside = z * cos - x * sin;
  return [ahead * cos - aside * sin, ahead * sin + aside * cos];
}

/** A small repeatable generator: a room must look the same on every screen and every redraw. */
export function randomFrom(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const seedOf = ({ x, y }: Cell) => (x + 64) * 131 + (y + 64) * 7919;

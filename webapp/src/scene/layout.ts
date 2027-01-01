import type { Cell } from '../protocol/Cell';
import type { Tile } from '../protocol/Tile';

/** From the centre of a tile to the middle of its sides, and to its corners. */
export const APOTHEM = 1.1;
export const CORNER = APOTHEM * Math.SQRT2;
/** How thick a tile is. Pawns stand at zero, so the table is that far under. */
export const THICK = 0.11;
export const TABLE = -THICK;
/** Half a side of a slip, the small tile laid across the border of two rooms. */
export const SLIP_HALF = 0.46;

export type Point = readonly [x: number, y: number, z: number];
export type Spot = readonly [x: number, z: number];

export const toWorld = (cell: Cell, y = 0): [number, number, number] => [
  2 * APOTHEM * cell.x,
  y,
  2 * APOTHEM * cell.y,
];

/** The room that a point of the table is in. */
export const cellAt = (x: number, z: number): Cell => ({
  x: Math.round(x / (2 * APOTHEM)),
  y: Math.round(z / (2 * APOTHEM)),
});

/** Angle of a direction on the table, from x towards z. */
export const angleOf = (dir: number) => (dir * Math.PI) / 2;

/** A spot drawn for a room that goes to the east, in one that goes to `dir`. */
export function turnedBy(dir: number, [x, z]: Spot): Spot {
  const [cos, sin] = [Math.cos(angleOf(dir)), Math.sin(angleOf(dir))];
  return [x * cos - z * sin, x * sin + z * cos];
}

/**
 * Spreads the pawns of one tile around its centre, alone in the middle. With a prowler, a
 * flood or a cave-in, they are pushed back to the front of the tile.
 */
export function standingSpot(index: number, total: number, crowded = false): Spot {
  const front = crowded ? 0.48 : 0;
  if (total <= 1) return [0, front];
  const angle = (index / total) * Math.PI * 2 + Math.PI / 6;
  const [wide, deep] = crowded ? [0.7, 0.36] : [0.52, 0.52];
  return [Math.cos(angle) * wide, front + Math.sin(angle) * deep];
}

/** From the middle of a tile to where one stands on either side of a wall. */
const ASIDE = 0.52;

/** A spot moved to the side of the wall, or to the end of the slide, where the pawn really is. */
export function onItsSide(
  spot: Spot,
  { feature, slope }: Pick<Tile, 'feature' | 'slope'>,
  side: number | null,
): Spot {
  if (slope === null) return spot;
  const beyond = feature === 'slide' || side === slope;
  const [x, z] = turnedBy(slope, [beyond ? ASIDE : -ASIDE, 0]);
  // They keep close to each other: there is half a tile for all of them.
  return [x + spot[0] * 0.55, z + spot[1] * 0.55];
}

/** Prowlers stand side by side, at the back of the tile when they have company. */
export function prowlerSpot(index: number, total: number, hunting: boolean): Spot {
  return [(index - (total - 1) / 2) * 0.66, hunting ? -0.48 : 0];
}

/** Where a piece is on its way, `part` being 0 at the start and 1 at the end: a hand carries it. */
export function hop(from: Point, to: Point, part: number): [number, number, number] {
  const eased = part * part * (3 - 2 * part);
  const far = Math.hypot(to[0] - from[0], to[2] - from[2]);
  const lift = Math.min(0.12 + far * 0.22, 0.75) * 4 * part * (1 - part);
  const at = (axis: 0 | 1 | 2) => from[axis] + (to[axis] - from[axis]) * eased;
  return [at(0), at(1) + lift, at(2)];
}

/** A small repeatable generator: a tile must look the same on every screen and every redraw. */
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

import type { Cell } from '../protocol/Cell';
import type { Feature } from '../protocol/Feature';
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

/** The room that a point of the ground is in. */
export const cellAt = (x: number, z: number): Cell => ({
  x: Math.round(x / (2 * APOTHEM)),
  y: Math.round(z / (2 * APOTHEM)),
});

/** Angle of a direction on the ground, from x towards z. */
export const angleOf = (dir: number) => (dir * Math.PI) / 2;

export type Spot = readonly [x: number, z: number];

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

type Ground = Pick<Tile, 'feature' | 'slope'>;

/**
 * How high the ground is across the rooms that are not flat, from the side one first came in by:
 * the numbers of `rooms.py`.
 */
const HEIGHTS: Partial<Record<Feature, Spot[]>> = {
  ledge: [
    [-1, 0],
    [-0.82, -0.12],
    [0.08, -0.12],
    [0.14, 0.78],
    [0.46, 0.78],
    [1.04, 0],
  ],
  slide: [
    [-1.04, 0],
    [-0.7, 0.5],
    [-0.56, 0.5],
    [0.36, -0.14],
    [0.82, -0.14],
    [1, 0],
  ],
};

/** Where the wall of a ledge and the slope of a slide start and stop: one climbs there, or slips. */
const STEEP: Partial<Record<Feature, Spot>> = { ledge: [0.08, 0.14], slide: [-0.56, 0.36] };

/** A spot as seen by whoever goes the way the room does: how far ahead it is, and how far aside. */
function seenAlong({ slope }: Ground, [x, z]: Spot): Spot {
  const [cos, sin] = [Math.cos(angleOf(slope ?? 0)), Math.sin(angleOf(slope ?? 0))];
  return [x * cos + z * sin, z * cos - x * sin];
}

/** The other way round. */
function placeOf({ slope }: Ground, [ahead, aside]: Spot): Spot {
  const [cos, sin] = [Math.cos(angleOf(slope ?? 0)), Math.sin(angleOf(slope ?? 0))];
  return [ahead * cos - aside * sin, ahead * sin + aside * cos];
}

/** How high the ground is at a spot of a room. */
export function groundAt(room: Ground | undefined, spot: Spot): number {
  const line = room && HEIGHTS[room.feature];
  if (!line) return FLOOR;
  const [ahead] = seenAlong(room, spot);
  const next = line.findIndex(([at]) => at > ahead);
  if (next < 0) return line[line.length - 1][1];
  const [to, high] = line[next];
  const [from, low] = line[Math.max(next - 1, 0)];
  return to === from ? high : low + ((high - low) * (ahead - from)) / (to - from);
}

/** How much the ground rises for a step ahead, where one cannot walk on it. Zero elsewhere. */
export function steepAt(room: Ground | undefined, spot: Spot): number {
  const steep = room && STEEP[room.feature];
  if (!steep) return 0;
  const [ahead, aside] = seenAlong(room, spot);
  const [low, high] = steep;
  if (ahead < low || ahead > high) return 0;
  const [bottom, top] = steep.map((end) => groundAt(room, placeOf(room, [end, aside])));
  return (top - bottom) / (high - low);
}

/** No further than this from the middle of a side is its way out. */
const WAY_OUT = 0.38;

/**
 * Where to head for, from a spot of a room, to get to another one in or out of it. The steep part of
 * a ledge or a slide is crossed along its rope, which is in the middle.
 */
export function passage(room: Ground | undefined, from: Spot, to: Spot): Spot {
  const steep = room && STEEP[room.feature];
  if (!steep) return to;
  const [at, goal] = [seenAlong(room, from), seenAlong(room, to)];
  // A charge has opened a side: one leaves by it without climbing anything.
  if (Math.abs(goal[1]) > APOTHEM && Math.abs(goal[0]) < APOTHEM)
    return placeOf(room, [Math.min(Math.max(at[0], -WAY_OUT), WAY_OUT), goal[1]]);
  const way = Math.sign(goal[0] - at[0]);
  const [near, far] = way > 0 ? steep : [steep[1], steep[0]];
  const short = (end: number) => (end - at[0]) * way > 1e-3;
  if (!short(far) || (goal[0] - near) * way < 0) return to;
  return placeOf(room, [short(near) ? near : far, 0]);
}

/**
 * Moves a spot to where one can stand: off the pit of a den, at the foot of a wall, or on top of it
 * for whoever came in by that `side`, and at the bottom of a slide.
 */
export function footing([x, z]: Spot, room?: Ground, side: number | null = null): Spot {
  if (room?.feature === 'den') return [0.28 + x * 0.7, 0.3 + z * 0.6];
  if (room?.feature === 'slide') {
    const [ahead, aside] = seenAlong(room, [x, z]);
    return placeOf(room, [0.6 + ahead * 0.3, aside * 0.62]);
  }
  if (room?.feature !== 'ledge') return [x, z];
  const [ahead, aside] = seenAlong(room, [x, z]);
  const above = side !== null && side === room.slope;
  // There is less room up there: they stand in a line.
  return above
    ? placeOf(room, [0.3 + ahead * 0.2, aside * 0.9 + ahead * 0.3])
    : placeOf(room, [-0.42 + ahead * 0.45, aside * 0.62]);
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

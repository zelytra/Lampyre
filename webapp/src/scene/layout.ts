import { isOpen, SIDES } from '../game/grid';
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

/** Explorers in a crevice wait one behind the other. */
export function inFile(index: number, total: number): Spot {
  const gap = Math.min(0.42, 1.5 / total);
  return [(index - (total - 1) / 2) * gap, 0];
}

type Ground = Pick<Tile, 'feature' | 'slope'> & Partial<Pick<Tile, 'openings'>>;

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

/** How many quarters a room that goes one way is turned by, from the one that goes to the east. */
export const wayOf = ({ feature, slope, openings = 0 }: Ground) =>
  feature === 'squeeze' ? (SIDES.find((dir) => isOpen(openings, dir)) ?? 0) : (slope ?? 0);

/** A spot as seen by whoever goes the way the room does: how far ahead it is, and how far aside. */
function seenAlong(room: Ground, [x, z]: Spot): Spot {
  const way = angleOf(wayOf(room));
  const [cos, sin] = [Math.cos(way), Math.sin(way)];
  return [x * cos + z * sin, z * cos - x * sin];
}

/** The other way round. */
function placeOf(room: Ground, [ahead, aside]: Spot): Spot {
  const way = angleOf(wayOf(room));
  const [cos, sin] = [Math.cos(way), Math.sin(way)];
  return [ahead * cos - aside * sin, ahead * sin + aside * cos];
}

/**
 * The bottom of a crevice, from one end to the other: how far ahead, and how far aside. Then how
 * high the rock is on each side of it. The numbers of `rooms.py`.
 */
const SEAM: Spot[] = [
  [-1, 0],
  [-0.5, 0.11],
  [0, -0.05],
  [0.5, 0.1],
  [1, 0],
];
const BANKS = { far: 0.8, near: 0.42 };
/** Half of what an explorer takes between the two walls. */
const GAP = 0.25;

/** How far along a broken line something is. */
function along(line: Spot[], at: number) {
  const next = line.findIndex(([ahead]) => ahead > at);
  if (next < 0) return line[line.length - 1][1];
  const [to, high] = line[next];
  const [from, low] = line[Math.max(next - 1, 0)];
  return to === from ? high : low + ((high - low) * (at - from)) / (to - from);
}

/** Between the two walls of a crevice: there one goes sideways. */
export function isTight(room: Ground | undefined, spot: Spot): boolean {
  if (room?.feature !== 'squeeze') return false;
  const [ahead, aside] = seenAlong(room, spot);
  return Math.abs(ahead) < 0.95 && Math.abs(aside - along(SEAM, ahead)) < GAP;
}

/** Where one looks between the two walls, the back against the higher one. */
export const outOf = (room: Ground) => -angleOf(wayOf(room));

/** How high the ground is at a spot of a room. */
export function groundAt(room: Ground | undefined, spot: Spot): number {
  if (room?.feature === 'squeeze') {
    const [ahead, aside] = seenAlong(room, spot);
    if (Math.abs(ahead) > 0.95 || isTight(room, spot)) return FLOOR;
    return aside < 0 ? BANKS.far : BANKS.near;
  }
  const line = room && HEIGHTS[room.feature];
  return line ? along(line, seenAlong(room, spot)[0]) : FLOOR;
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
 * a ledge or a slide is crossed along its rope, which is in the middle, and a crevice from one bend
 * to the next.
 */
export function passage(room: Ground | undefined, from: Spot, to: Spot): Spot {
  const steep = room && STEEP[room.feature];
  if (!steep && room?.feature !== 'squeeze') return to;
  const [at, goal] = [seenAlong(room, from), seenAlong(room, to)];
  // A charge has opened a side: one leaves by it without climbing anything.
  if (Math.abs(goal[1]) > APOTHEM && Math.abs(goal[0]) < APOTHEM)
    return placeOf(room, [Math.min(Math.max(at[0], -WAY_OUT), WAY_OUT), goal[1]]);
  const way = Math.sign(goal[0] - at[0]);
  if (!steep) {
    const bends = way > 0 ? SEAM : SEAM.toReversed();
    const bend = bends.find(
      ([ahead]) => (ahead - at[0]) * way > 1e-3 && (goal[0] - ahead) * way > 0,
    );
    return bend ? placeOf(room, bend) : to;
  }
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
  if (room?.feature === 'squeeze') return placeOf(room, [x, along(SEAM, x)]);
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

/** The same for a prowler, which does not fit in a crevice: it waits above, on the higher side. */
export const perch = (spot: Spot, room?: Ground): Spot =>
  room?.feature === 'squeeze' ? placeOf(room, [spot[0], -0.5]) : footing(spot, room);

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

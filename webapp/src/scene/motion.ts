import { MathUtils, type Vector3 } from 'three';
import { tileAt } from '../game/grid';
import type { Tile } from '../protocol/Tile';
import { cellAt, groundAt, isTight, outOf, passage, type Spot, steepAt, toWorld } from './layout';

/** Moves a point towards a target at a pace that does not depend on the frame rate. */
export function glide(point: Vector3, to: readonly number[], speed: number, delta: number) {
  point.x = MathUtils.damp(point.x, to[0], speed, delta);
  point.y = MathUtils.damp(point.y, to[1], speed, delta);
  point.z = MathUtils.damp(point.z, to[2], speed, delta);
}

export const flatDistance = (a: Vector3, to: readonly number[]) =>
  Math.hypot(a.x - to[0], a.z - to[2]);

/**
 * Walks a point along the ground at a steady pace, so that feet do not slide, and faster when it has
 * fallen behind. Returns how far it still has to go.
 */
export function walk(point: Vector3, to: readonly number[], pace: number, delta: number) {
  const left = flatDistance(point, to);
  const step = Math.max(pace, left * 1.4) * delta;
  const part = left > step ? step / left : 1;
  point.x += (to[0] - point.x) * part;
  point.z += (to[2] - point.z) * part;
  return Math.max(left - step, 0);
}

/** What is left of a pace along a rope, down a slope, and sideways between two walls. */
const CLIMB = 0.42;
const SLIP = 0.9;
const SIDLE = 0.34;

export interface Progress {
  /** How far it still has to go. */
  left: number;
  /** The way it goes now, as an angle around the vertical. */
  heading: number;
  /** How much the ground rises for a step ahead, where one climbs or slips: zero where one walks. */
  grade: number;
  /** Between the two walls of a crevice: 1 to go to one's left, -1 to one's right. Zero elsewhere. */
  aside: number;
  /** The room it is in, and how high it stands there. */
  room?: Tile;
  ground: number;
}

/**
 * Takes a point through the rooms, by the rope where the ground is too steep to walk. Whoever `clings`
 * to the rock goes over a crevice, and not through it.
 */
export function travel(
  point: Vector3,
  to: readonly number[],
  tiles: Tile[],
  pace: number,
  delta: number,
  clings = false,
): Progress {
  const cell = cellAt(point.x, point.z);
  const [x, , z] = toWorld(cell);
  const room = tileAt(tiles, cell);
  const here: Spot = [point.x - x, point.z - z];
  const goal: Spot = [to[0] - x, to[2] - z];
  const over = clings && room?.feature === 'squeeze';
  const there = over ? goal : passage(room, here, goal);
  const tight = !over && isTight(room, here);
  const next = [x + there[0], 0, z + there[1]];
  // Just ahead: at the foot of a wall, it is about to climb already.
  const nudge = 0.01 / Math.max(flatDistance(point, next), 0.01);
  const ahead: Spot = [
    here[0] + (there[0] - here[0]) * nudge,
    here[1] + (there[1] - here[1]) * nudge,
  ];
  const steep = Math.abs(steepAt(room, ahead));
  const up = groundAt(room, ahead) > groundAt(room, here);
  if (steep) walk(point, next, (pace * (up ? CLIMB : SLIP)) / Math.hypot(1, steep), delta);
  else if (tight) walk(point, next, pace * SIDLE, delta);
  else walk(point, next, Math.max(pace, flatDistance(point, to) * 1.4), delta);
  const left = flatDistance(point, to);
  const heading = Math.atan2(there[0] - here[0], there[1] - here[1]);
  return {
    left: left < 1e-3 ? 0 : left,
    heading,
    grade: up ? steep : -steep,
    aside: tight && room ? Math.sign(Math.sin(heading - outOf(room))) : 0,
    room,
    ground: groundAt(room, [point.x - x, point.z - z]),
  };
}

/** An angle between minus and plus half a turn. */
export const wrapped = (angle: number) =>
  MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;

/** Turns an angle towards another by the short way round. */
export const turn = (from: number, to: number, speed: number, delta: number) =>
  from + MathUtils.damp(0, wrapped(to - from), speed, delta);

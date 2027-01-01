import { MathUtils, type Vector3 } from 'three';
import { tileAt } from '../game/grid';
import type { Tile } from '../protocol/Tile';
import { cellAt, groundAt, passage, type Spot, steepAt, toWorld } from './layout';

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

/** What is left of a pace along a rope, and down a slope. */
const CLIMB = 0.42;
const SLIP = 0.9;

export interface Progress {
  /** How far it still has to go. */
  left: number;
  /** The way it goes now, as an angle around the vertical. */
  heading: number;
  /** How much the ground rises for a step ahead, where one climbs or slips: zero where one walks. */
  grade: number;
  /** The room it is in, and how high it stands there. */
  room?: Tile;
  ground: number;
}

/** Takes a point through the rooms, by the rope where the ground is too steep to walk. */
export function travel(
  point: Vector3,
  to: readonly number[],
  tiles: Tile[],
  pace: number,
  delta: number,
): Progress {
  const cell = cellAt(point.x, point.z);
  const [x, , z] = toWorld(cell);
  const room = tileAt(tiles, cell);
  const here: Spot = [point.x - x, point.z - z];
  const there = passage(room, here, [to[0] - x, to[2] - z]);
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
  else walk(point, next, Math.max(pace, flatDistance(point, to) * 1.4), delta);
  const left = flatDistance(point, to);
  return {
    left: left < 1e-3 ? 0 : left,
    heading: Math.atan2(there[0] - here[0], there[1] - here[1]),
    grade: up ? steep : -steep,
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

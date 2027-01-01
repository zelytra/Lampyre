import { MathUtils, type Vector3 } from 'three';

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

/** An angle between minus and plus half a turn. */
export const wrapped = (angle: number) =>
  MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;

/** Turns an angle towards another by the short way round. */
export const turn = (from: number, to: number, speed: number, delta: number) =>
  from + MathUtils.damp(0, wrapped(to - from), speed, delta);

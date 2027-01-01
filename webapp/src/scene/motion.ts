import { MathUtils, type Vector3 } from 'three';

/** Moves a point towards a target at a pace that does not depend on the frame rate. */
export function glide(point: Vector3, to: readonly number[], speed: number, delta: number) {
  point.x = MathUtils.damp(point.x, to[0], speed, delta);
  point.y = MathUtils.damp(point.y, to[1], speed, delta);
  point.z = MathUtils.damp(point.z, to[2], speed, delta);
}

export const flatDistance = (a: Vector3, to: readonly number[]) =>
  Math.hypot(a.x - to[0], a.z - to[2]);

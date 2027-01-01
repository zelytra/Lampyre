import {
  BufferAttribute,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  Euler,
  RingGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isOpen, SIDES } from '../game/grid';
import type { Feature } from '../protocol/Feature';
import { angleOf, APOTHEM, CORNER, randomFrom } from './layout';
import { FLOOR_COLOR } from './palette';

type Random = () => number;

function paint(geometry: BufferGeometry, color: Color, random: Random) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  const count = flat.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  for (let face = 0; face < count; face += 3) {
    const shade = color.clone().multiplyScalar(0.82 + random() * 0.36);
    for (let corner = 0; corner < 3; corner += 1) shade.toArray(colors, (face + corner) * 3);
  }
  flat.setAttribute('color', new BufferAttribute(colors, 3));
  return flat;
}

function boulder(random: Random, color: Color, at: Vector3, width: number, height: number) {
  const matrix = new Matrix4().compose(
    at,
    new Quaternion().setFromEuler(new Euler(random() * 0.5, random() * 6, random() * 0.5)),
    new Vector3(width, height, width),
  );
  return paint(new IcosahedronGeometry(1, 0), color, random).applyMatrix4(matrix);
}

/** From the centre to the edge of the square, in the direction `angle`. */
function edgeAt(angle: number) {
  const side = Math.PI / 2;
  return APOTHEM / Math.cos(angle - Math.round(angle / side) * side);
}

/** How deep the pool of a basin is dug, and how far it spreads. */
const POOL_DEPTH = 0.16;
export const POOL_RADIUS = 0.72;

/** Worn stone, never higher than the feet of the explorers. A basin is dug out in its middle. */
function buildFloor(dug: boolean, seed: number) {
  const floor = new RingGeometry(0.001, 1, 24, 6);
  floor.rotateX(-Math.PI / 2);
  const at = floor.getAttribute('position');
  for (let i = 0; i < at.count; i += 1) {
    const angle = Math.atan2(at.getZ(i), at.getX(i));
    const reach = Math.hypot(at.getX(i), at.getZ(i));
    const out = reach * edgeAt(angle) * 0.985;
    const [x, z] = [Math.cos(angle) * out, Math.sin(angle) * out];
    const wear = Math.abs(Math.sin(x * 7 + seed) * Math.cos(z * 6 - seed)) * 0.035;
    const pool = dug ? POOL_DEPTH * Math.min(1, Math.max(0, (POOL_RADIUS - out) / 0.18)) : 0;
    at.setXYZ(i, x, -wear - pool, z);
  }
  return floor;
}

/** A hexagonal column of basalt standing on the edge of a room. */
function column(random: Random, color: Color, at: Vector3, width: number, height: number) {
  const shaft = new CylinderGeometry(width * 0.92, width, height + 0.3, 6);
  shaft.rotateY(random() * 0.3);
  shaft.rotateX((random() - 0.5) * 0.12);
  shaft.translate(at.x, height / 2 - 0.15, at.z);
  return paint(shaft, color, random);
}

function spike(random: Random, color: Color, at: Vector3, height: number) {
  const cone = new ConeGeometry(height * 0.24, height, 6);
  cone.rotateZ((random() - 0.5) * 0.25);
  cone.translate(at.x, height / 2 - 0.03, at.z);
  return paint(cone, color, random);
}

const BASALT = new Color('#47525b');
const LIMESTONE = new Color('#b3a486');

/** A point of the side `dir`: `along` it from -0.5 to 0.5, `out` from the centre in apothems. */
function onSide(dir: number, along: number, out: number) {
  const angle = angleOf(dir);
  const x = Math.cos(angle) * APOTHEM * out - Math.sin(angle) * along * 2 * APOTHEM;
  const z = Math.sin(angle) * APOTHEM * out + Math.cos(angle) * along * 2 * APOTHEM;
  return new Vector3(x, 0, z);
}

/**
 * The stone of a room in a single mesh: its floor, a rank of basalt columns along each closed
 * side, and a gap between shorter ones for each opening. One draw call per room, whatever it holds.
 */
export function buildRoom(openings: number, feature: Feature, seed: number): BufferGeometry {
  const random = randomFrom(seed);
  const dug = feature === 'basin';
  const ground = new Color(FLOOR_COLOR[feature]);
  const slab = new CylinderGeometry(CORNER * 0.985, CORNER * 0.9, 0.36, 4, 1, true);
  slab.rotateY(Math.PI / 4);
  slab.translate(0, -0.2, 0);
  const parts = [paint(slab, ground, random), paint(buildFloor(dug, seed), ground, random)];

  for (const dir of SIDES) {
    if (isOpen(openings, dir)) {
      for (const along of [-0.45, -0.35, 0.35, 0.45]) {
        const height = 0.12 + Math.abs(along) * 0.9 + random() * 0.1;
        const at = onSide(dir, along, 0.93 + random() * 0.03);
        parts.push(column(random, BASALT, at, 0.12 + random() * 0.02, height));
      }
      for (const along of [-0.25, 0.25]) {
        const size = 0.07 + random() * 0.04;
        parts.push(boulder(random, BASALT, onSide(dir, along, 0.9), size, size));
      }
      continue;
    }
    for (let along = -0.45; along < 0.5; along += 0.1) {
      // Taller towards the corners: the board reads as cells rather than as one flat wall.
      const height = 0.46 + Math.abs(along) * 0.28 + random() * 0.13;
      const at = onSide(dir, along, 0.93 + random() * 0.03);
      parts.push(column(random, BASALT, at, 0.115 + random() * 0.02, height));
    }
    for (let fallen = 0; fallen < 2; fallen += 1) {
      const size = 0.05 + random() * 0.06;
      const at = onSide(dir, (random() - 0.5) * 0.8, 0.74 + random() * 0.06);
      parts.push(boulder(random, BASALT, at, size, size * 0.8));
    }
    if (random() < (dug ? 0.9 : 0.35)) {
      const at = onSide(dir, (random() - 0.5) * 0.7, 0.8);
      parts.push(spike(random, dug ? LIMESTONE : BASALT, at, 0.22 + random() * 0.2));
    }
  }

  if (dug) {
    const stones = 17;
    for (let index = 0; index < stones; index += 1) {
      const angle = (index / stones) * Math.PI * 2;
      const out = POOL_RADIUS + (random() - 0.5) * 0.06;
      const at = new Vector3(Math.cos(angle) * out, 0, Math.sin(angle) * out);
      parts.push(boulder(random, LIMESTONE, at, 0.1 + random() * 0.05, 0.035 + random() * 0.02));
    }
  }

  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** Glowing quartz at the foot of some closed sides, or nothing when the room has none. */
export function buildCrystals(openings: number, seed: number): BufferGeometry | null {
  const random = randomFrom(seed + 41);
  const parts: BufferGeometry[] = [];
  for (const dir of SIDES) {
    if (isOpen(openings, dir) || random() > 0.4) continue;
    const foot = onSide(dir, (random() - 0.5) * 0.6, 0.78);
    for (let index = 0; index < 4; index += 1) {
      const height = 0.1 + random() * 0.14;
      const crystal = new OctahedronGeometry(1, 0);
      crystal.scale(height * 0.28, height, height * 0.28);
      crystal.rotateZ((random() - 0.5) * 1.1);
      crystal.rotateX((random() - 0.5) * 1.1);
      const [dx, dz] = [(random() - 0.5) * 0.16, (random() - 0.5) * 0.16];
      crystal.translate(foot.x + dx, height * 0.5, foot.z + dz);
      parts.push(crystal);
    }
  }
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

/** A heap in the middle of the room, for a collapsed fault. */
export function buildRubble(seed: number): BufferGeometry {
  const random = randomFrom(seed + 17);
  const color = new Color('#8a6a58');
  const parts = Array.from({ length: 11 }, (_, index) => {
    const angle = index * 2.4;
    const distance = 0.08 + index * 0.06;
    const size = 0.3 - index * 0.014;
    const at = new Vector3(Math.cos(angle) * distance, size * 0.6, Math.sin(angle) * distance);
    return boulder(random, color, at, size, size * 0.9);
  });
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

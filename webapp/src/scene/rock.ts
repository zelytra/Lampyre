import {
  BufferAttribute,
  BufferGeometry,
  type InterleavedBufferAttribute,
  type Mesh,
  type Object3D,
  Vector3,
} from 'three';
import { isOpen, SIDES } from '../game/grid';
import type { Feature } from '../protocol/Feature';
import type { Tile } from '../protocol/Tile';
import { angleOf, randomFrom, wayOf } from './layout';

/** A piece of cave as Blender made it, in plain numbers: see `stone.ts` for what they mean. */
interface Piece {
  position: Float32Array;
  normal: Float32Array;
  color: Float32Array;
  live: Float32Array;
  index: Uint32Array;
}

/** The pieces by name: grounds, walls, gates, corners and ropes. */
export type Kit = Map<string, Piece>;

type Attribute = BufferAttribute | InterleavedBufferAttribute;

function numbers(attribute: Attribute, size: number) {
  const read = new Float32Array(attribute.count * size);
  for (let i = 0; i < attribute.count; i += 1)
    for (let part = 0; part < size; part += 1)
      read[i * size + part] = attribute.getComponent(i, part);
  return read;
}

/** Takes the pieces out of their file, where they are packed in small numbers. */
export function kitOf(scene: Object3D): Kit {
  const kit: Kit = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((object) => {
    if (!('isMesh' in object)) return;
    const { geometry, matrixWorld, name } = object as Mesh;
    const position = numbers(geometry.getAttribute('position'), 3);
    const at = new Vector3();
    for (let i = 0; i < position.length; i += 3)
      at.fromArray(position, i).applyMatrix4(matrixWorld).toArray(position, i);
    kit.set(name, {
      position,
      normal: numbers(geometry.getAttribute('normal'), 3),
      color: numbers(geometry.getAttribute('color'), 4),
      live: numbers(geometry.getAttribute('uv'), 2),
      index: Uint32Array.from(geometry.index?.array ?? []),
    });
  });
  return kit;
}

/** Puts pieces together in a single mesh, each turned by some quarters from the east. */
function assemble(parts: { piece: Piece; turns: number }[]) {
  const points = parts.reduce((sum, { piece }) => sum + piece.position.length / 3, 0);
  const corners = parts.reduce((sum, { piece }) => sum + piece.index.length, 0);
  const position = new Float32Array(points * 3);
  const normal = new Int8Array(points * 4);
  const color = new Uint16Array(points * 4);
  const live = new Uint8Array(points * 4);
  const index = new Uint32Array(corners);
  let [at, corner] = [0, 0];
  for (const { piece, turns } of parts) {
    const [cos, sin] = [Math.cos(angleOf(turns)), Math.sin(angleOf(turns))];
    const count = piece.position.length / 3;
    for (let i = 0; i < count; i += 1) {
      const to = at + i;
      const [x, y, z] = [0, 1, 2].map((part) => piece.position[i * 3 + part]);
      position[to * 3] = x * cos - z * sin;
      position[to * 3 + 1] = y;
      position[to * 3 + 2] = x * sin + z * cos;
      const [nx, ny, nz] = [0, 1, 2].map((part) => piece.normal[i * 3 + part]);
      normal[to * 4] = (nx * cos - nz * sin) * 127;
      normal[to * 4 + 1] = ny * 127;
      normal[to * 4 + 2] = (nx * sin + nz * cos) * 127;
      for (let part = 0; part < 4; part += 1)
        color[to * 4 + part] = piece.color[i * 4 + part] * 65535;
      for (let part = 0; part < 2; part += 1) live[to * 4 + part] = piece.live[i * 2 + part] * 255;
    }
    for (let i = 0; i < piece.index.length; i += 1) index[corner + i] = piece.index[i] + at;
    at += count;
    corner += piece.index.length;
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 4, true));
  geometry.setAttribute('color', new BufferAttribute(color, 4, true));
  geometry.setAttribute('live', new BufferAttribute(live, 4, true));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

function take(kit: Kit, name: string) {
  const piece = kit.get(name);
  if (!piece) throw new Error(`The cave has no piece called ${name}`);
  return piece;
}

/** A piece on its own, as it was made: for the east. */
export const buildPiece = (kit: Kit, name: string) =>
  assemble([{ piece: take(kit, name), turns: 0 }]);

type Shape = Pick<Tile, 'openings' | 'feature' | 'slope'>;

/** Those with a front and a back: the gantry of the lift, the pit that `footing` goes around. */
const STRAIGHT = new Set<Feature>(['lift', 'den', 'skylight']);
/** Those that one goes through from one end to the other. */
const ONE_WAY = new Set<Feature>(['ledge', 'slide', 'squeeze']);

/** How many quarters the ground is turned by. */
function turnsOf(shape: Shape, random: () => number) {
  if (ONE_WAY.has(shape.feature)) return wayOf(shape);
  return STRAIGHT.has(shape.feature) ? 0 : Math.floor(random() * 4);
}

const WALLS = 6;
const GATES = 2;
const CORNERS = 2;

/**
 * The stone of a room in a single mesh: the ground of its kind, a wall along each closed side, a way
 * through on the others, and the corners. One draw call per room, whatever it holds.
 */
export function buildRoom(kit: Kit, room: Shape, seed: number): BufferGeometry {
  const random = randomFrom(seed);
  const pick = (name: string, count: number) => take(kit, `${name}${Math.floor(random() * count)}`);
  const ground = { piece: take(kit, room.feature), turns: turnsOf(room, random) };
  const around = SIDES.flatMap((dir) => [
    { piece: isOpen(room.openings, dir) ? pick('gate', GATES) : pick('wall', WALLS), turns: dir },
    { piece: pick('corner', CORNERS), turns: dir },
  ]);
  return assemble([ground, ...around]);
}

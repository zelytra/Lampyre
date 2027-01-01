import { type BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Feature } from '../protocol/Feature';
import { angleOf, APOTHEM, footing, prowlerSpot, standingSpot } from './layout';
import rooms from './models/rooms.glb?inline';
import { buildRoom, type Kit, kitOf } from './rock';

const EAST_ONLY = 0b0001;
const FEATURES: Feature[] = [
  'lift',
  'gallery',
  'basin',
  'fault',
  'spores',
  'den',
  'squeeze',
  'ledge',
  'slide',
  'rough',
  'skylight',
];

let kit: Kit;
beforeAll(async () => {
  const bytes = Uint8Array.from(atob(rooms.split(',')[1]), (char) => char.charCodeAt(0));
  kit = kitOf((await new GLTFLoader().parseAsync(bytes.buffer, '')).scene);
});

const build = (feature: Feature, seed: number, slope: number | null = null) =>
  buildRoom(kit, { openings: EAST_ONLY, feature, slope }, seed);

/** The highest point of `room` in the way out through `dir`, explorers' width included. */
function heightAcross(room: BufferGeometry, dir: number, width = 0.3) {
  const at = room.getAttribute('position');
  const [x, z] = [Math.cos(angleOf(dir)), Math.sin(angleOf(dir))];
  let highest = -Infinity;
  for (let i = 0; i < at.count; i += 1) {
    const out = at.getX(i) * x + at.getZ(i) * z;
    const along = at.getZ(i) * x - at.getX(i) * z;
    if (out > APOTHEM * 0.7 && Math.abs(along) < width) highest = Math.max(highest, at.getY(i));
  }
  return highest;
}

const DOWN = new Vector3(0, -1, 0);

/** What one would stand on there, or hit one's head on. */
function groundAt(room: BufferGeometry, [x, z]: readonly number[]) {
  const [hit] = new Raycaster(new Vector3(x, 1.1, z), DOWN).intersectObject(new Mesh(room));
  return hit?.point.y ?? -Infinity;
}

test('an open side leaves the way free, a closed one is walled', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const room = build('gallery', seed);
    expect(heightAcross(room, 0)).toBeLessThan(0.1);
    for (const closed of [1, 2, 3]) expect(heightAcross(room, closed)).toBeGreaterThan(0.45);
  }
});

test.each(FEATURES)('one can walk out of a room of the kind %s', (feature) => {
  // Two stones almost touch at the ends of a squeeze: that is what it is.
  const width = feature === 'squeeze' ? 0.08 : 0.3;
  for (let seed = 0; seed < 4; seed += 1)
    expect(heightAcross(build(feature, seed), 0, width)).toBeLessThan(0.1);
});

test('rooms are square, and two neighbours touch without overlapping', () => {
  const at = build('gallery', 1).getAttribute('position');
  const reach = { x: 0, z: 0, corner: 0 };
  for (let i = 0; i < at.count; i += 1) {
    const [x, z] = [Math.abs(at.getX(i)), Math.abs(at.getZ(i))];
    if (at.getY(i) > 0) continue;
    reach.x = Math.max(reach.x, x);
    reach.z = Math.max(reach.z, z);
    reach.corner = Math.max(reach.corner, Math.min(x, z));
  }
  for (const length of Object.values(reach)) {
    expect(length).toBeGreaterThan(APOTHEM * 0.95);
    expect(length).toBeLessThan(APOTHEM * 1.12);
  }
});

test('the floor of a basin is dug out, the others are level with the explorers', () => {
  expect(groundAt(build('basin', 3), [0.05, 0.05])).toBeLessThan(-0.1);
  const level = groundAt(build('gallery', 3), [0.05, 0.05]);
  expect(level).toBeLessThanOrEqual(0);
  expect(level).toBeGreaterThan(-0.05);
});

test('a room looks the same each time it is drawn', () => {
  const positions = () => build('spores', 9).getAttribute('position').array;
  expect(positions()).toEqual(positions());
});

test('a room that goes down is turned the way it goes', () => {
  const overTheEdge = { east: [0.55, 0], south: [0, 0.55] };
  expect(groundAt(build('ledge', 1, 0), overTheEdge.east)).toBeLessThan(-0.3);
  expect(groundAt(build('ledge', 1, 0), overTheEdge.south)).toBeGreaterThan(-0.1);
  expect(groundAt(build('ledge', 1, 1), overTheEdge.south)).toBeLessThan(-0.3);
});

describe.each(['den', 'ledge'] as const)('in a %s', (feature) => {
  it.each([0, 1, 2, 3])('nobody stands over the hole, when it goes down to %i', (slope) => {
    const room = build(feature, 1, slope);
    const spots = [1, 2, 6].flatMap((total) =>
      Array.from({ length: total }, (_, index) => [
        standingSpot(index, total),
        standingSpot(index, total, true),
      ]).flat(),
    );
    spots.push(prowlerSpot(0, 1, false), prowlerSpot(0, 1, true));
    for (const spot of spots)
      expect(groundAt(room, footing(spot, { feature, slope }))).toBeGreaterThan(-0.15);
  });
});

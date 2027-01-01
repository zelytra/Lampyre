import { type BufferGeometry, Mesh, Raycaster, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Feature } from '../protocol/Feature';
import { tile } from '../test/views';
import {
  angleOf,
  APOTHEM,
  footing,
  groundAt,
  inFile,
  perch,
  prowlerSpot,
  standingSpot,
  steepAt,
} from './layout';
import rooms from './models/rooms.glb?inline';
import { travel } from './motion';
import { buildRoom, type Kit, kitOf } from './rock';

const EAST_ONLY = 0b0001;
const ALL_OPEN = 0b1111;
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

const build = (feature: Feature, seed: number, slope: number | null = null, openings = EAST_ONLY) =>
  buildRoom(kit, { openings, feature, slope }, seed);

/**
 * What stands highest above the ground of `room` in the way out through `dir`, explorers' width
 * included.
 */
function heightAcross(
  room: BufferGeometry,
  dir: number,
  {
    width = 0.3,
    ground = () => 0,
  }: { width?: number; ground?: (x: number, z: number) => number } = {},
) {
  const at = room.getAttribute('position');
  const [x, z] = [Math.cos(angleOf(dir)), Math.sin(angleOf(dir))];
  let highest = -Infinity;
  for (let i = 0; i < at.count; i += 1) {
    const out = at.getX(i) * x + at.getZ(i) * z;
    const along = at.getZ(i) * x - at.getX(i) * z;
    if (out > APOTHEM * 0.7 && Math.abs(along) < width)
      highest = Math.max(highest, at.getY(i) - ground(at.getX(i), at.getZ(i)));
  }
  return highest;
}

const DOWN = new Vector3(0, -1, 0);

/** What one would stand on there, or hit one's head on. */
function rockAt(room: BufferGeometry, [x, z]: readonly number[]) {
  const [hit] = new Raycaster(new Vector3(x, 1.4, z), DOWN).intersectObject(new Mesh(room));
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
  // The two walls of a squeeze almost touch: that is what it is.
  const width = feature === 'squeeze' ? 0.08 : 0.3;
  // A ledge and a slide go up and down: the way is clear when nothing stands on their ground.
  const ground = (x: number, z: number) => groundAt({ feature, slope: 0 }, [x, z]);
  for (let seed = 0; seed < 4; seed += 1)
    expect(heightAcross(build(feature, seed, 0), 0, { width, ground })).toBeLessThan(0.1);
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
  expect(rockAt(build('basin', 3), [0.05, 0.05])).toBeLessThan(-0.1);
  const level = rockAt(build('gallery', 3), [0.05, 0.05]);
  expect(level).toBeLessThanOrEqual(0);
  expect(level).toBeGreaterThan(-0.05);
});

test('a room looks the same each time it is drawn', () => {
  const positions = () => build('spores', 9).getAttribute('position').array;
  expect(positions()).toEqual(positions());
});

describe.each(['ledge', 'slide'] as const)('a %s', (feature) => {
  it.each([0, 1, 2, 3])('has its rock where the figures walk, turned to %i', (slope) => {
    const rock = build(feature, 1, slope, ALL_OPEN);
    const room = { feature, slope };
    const [cos, sin] = [Math.cos(angleOf(slope)), Math.sin(angleOf(slope))];
    for (let ahead = -0.9; ahead <= 0.95; ahead += 0.05)
      for (const aside of [-0.2, 0, 0.2]) {
        const spot = [ahead * cos - aside * sin, ahead * sin + aside * cos] as const;
        // The wall is too sheer to be measured from above.
        const sheer = [-0.08, 0, 0.08].some(
          (by) => steepAt(room, [spot[0] + by * cos, spot[1] + by * sin]) > 2,
        );
        if (!sheer) expect(Math.abs(rockAt(rock, spot) - groundAt(room, spot))).toBeLessThan(0.11);
      }
  });
});

it('a wall is as tall as an explorer, and a slide too slippery to walk up', () => {
  const [foot, top] = [-0.1, 0.25].map((x) => rockAt(build('ledge', 1, 0), [x, 0.15]));
  expect(top - foot).toBeGreaterThan(0.8);
  const [low, high] = [0.3, -0.5].map((x) => rockAt(build('slide', 1, 0), [x, 0]));
  expect(high - low).toBeGreaterThan(0.5);
});

describe.each(['den', 'ledge', 'slide'] as const)('in a %s', (feature) => {
  it.each([0, 1, 2, 3])('everybody has the ground under their feet, turned to %i', (slope) => {
    const rock = build(feature, 1, slope, ALL_OPEN);
    const room = { feature, slope };
    const spots = [1, 2, 6].flatMap((total) =>
      Array.from({ length: total }, (_, index) => [
        standingSpot(index, total),
        standingSpot(index, total, true),
      ]).flat(),
    );
    spots.push(prowlerSpot(0, 1, false), prowlerSpot(0, 1, true));
    for (const spot of spots)
      for (const side of [null, slope]) {
        const at = footing(spot, room, side);
        const over = rockAt(rock, at) - groundAt(room, at);
        expect(over).toBeGreaterThan(-0.15);
        // A stone at the edge of a den may be stood on.
        expect(over).toBeLessThan(feature === 'den' ? 0.3 : 0.1);
      }
  });
});

describe.each([0, 1])('a crevice turned to %i', (turns) => {
  const openings = 0b0101 << turns;
  const room = tile({ feature: 'squeeze', openings });
  const beyond = tile({ pos: { x: 1 - turns, y: turns }, openings });
  const [x, z] = [Math.cos(angleOf(turns)), Math.sin(angleOf(turns))];
  let rock: BufferGeometry;
  beforeAll(() => {
    rock = build('squeeze', 1, null, openings);
  });

  it('is gone through between two walls, close on both sides', () => {
    const point = new Vector3(-1.1 * x, 0, -1.1 * z);
    const walls = { left: 0, right: 0, steps: 0 };
    for (let step = 0; step < 400; step += 1) {
      travel(point, [2.2 * x, 0, 2.2 * z], [room, beyond], 2.5, 0.02);
      if (Math.abs(point.x * x + point.z * z) > 0.75) continue;
      expect(rockAt(rock, [point.x, point.z])).toBeLessThan(0.1);
      walls.steps += 1;
      if (rockAt(rock, [point.x - 0.34 * z, point.z - 0.34 * x]) > 0.3) walls.left += 1;
      if (rockAt(rock, [point.x + 0.34 * z, point.z + 0.34 * x]) > 0.3) walls.right += 1;
    }
    expect(walls.steps).toBeGreaterThan(50);
    expect(walls.left).toBe(walls.steps);
    expect(walls.right).toBe(walls.steps);
    expect(point.x * x + point.z * z).toBeCloseTo(2.2);
  });

  it.each([1, 2, 4])('has room for %i explorers, one behind the other', (total) => {
    const spots = Array.from({ length: total }, (_, index) => footing(inFile(index, total), room));
    for (const spot of spots) expect(rockAt(rock, spot)).toBeLessThan(0.1);
    for (const [index, [ax, az]] of spots.slice(1).entries())
      expect(Math.hypot(ax - spots[index][0], az - spots[index][1])).toBeGreaterThan(0.35);
  });

  it('has a prowler wait on top of it', () => {
    const at = perch(prowlerSpot(0, 1, true), room);
    expect(groundAt(room, at)).toBeGreaterThan(0.5);
    expect(Math.abs(rockAt(rock, at) - groundAt(room, at))).toBeLessThan(0.2);
  });
});

test.each(['ledge', 'slide', 'squeeze'] as const)(
  'the sides of a %s are broken rock',
  (feature) => {
    const { position, index } = kit.get(feature)!;
    const point = (corner: number) => new Vector3().fromArray(position, index[corner] * 3);
    const area = { all: 0, tall: 0 };
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [point(i), point(i + 1), point(i + 2)];
      const way = b.clone().sub(a).cross(c.clone().sub(a));
      const size = way.length() / 2;
      way.normalize();
      const outwards = [a, b, c].every(({ x, z }) => x * way.x + z * way.z > APOTHEM * 0.85);
      const [low, high] = [Math.min(a.y, b.y, c.y), Math.max(a.y, b.y, c.y)];
      if (!outwards || high < 0.1) continue;
      area.all += size;
      if (high - low > 0.35) area.tall += size;
    }
    // Faces that go from the top to the bottom make a flat black patch.
    expect(area.tall / area.all).toBeLessThan(0.1);
  },
);

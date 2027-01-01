import type { BufferGeometry } from 'three';
import { angleOf, APOTHEM } from './layout';
import { buildRoom } from './rock';

const EAST_ONLY = 0b0001;

/** The highest point of `room` in the way out through `dir`, explorers' width included. */
function heightAcross(room: BufferGeometry, dir: number) {
  const at = room.getAttribute('position');
  const [x, z] = [Math.cos(angleOf(dir)), Math.sin(angleOf(dir))];
  let highest = -Infinity;
  for (let i = 0; i < at.count; i += 1) {
    const out = at.getX(i) * x + at.getZ(i) * z;
    const along = at.getZ(i) * x - at.getX(i) * z;
    if (out > APOTHEM * 0.7 && Math.abs(along) < 0.3) highest = Math.max(highest, at.getY(i));
  }
  return highest;
}

function lowestInTheMiddle(room: BufferGeometry) {
  const at = room.getAttribute('position');
  let floor = -Infinity;
  for (let i = 0; i < at.count; i += 1)
    if (Math.hypot(at.getX(i), at.getZ(i)) < 0.2) floor = Math.max(floor, at.getY(i));
  return floor;
}

test('an open side leaves the way free, a closed one is walled', () => {
  for (let seed = 0; seed < 40; seed += 1) {
    const room = buildRoom(EAST_ONLY, 'gallery', seed);
    expect(heightAcross(room, 0)).toBeLessThan(0.1);
    for (const closed of [1, 2, 3]) expect(heightAcross(room, closed)).toBeGreaterThan(0.45);
  }
});

test('rooms are square, and two neighbours touch without overlapping', () => {
  const at = buildRoom(EAST_ONLY, 'gallery', 1).getAttribute('position');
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
  expect(lowestInTheMiddle(buildRoom(EAST_ONLY, 'basin', 3))).toBeLessThan(-0.1);
  const level = lowestInTheMiddle(buildRoom(EAST_ONLY, 'gallery', 3));
  expect(level).toBeLessThanOrEqual(0);
  expect(level).toBeGreaterThan(-0.05);
});

test('a room looks the same each time it is drawn', () => {
  const positions = () => buildRoom(EAST_ONLY, 'spores', 9).getAttribute('position').array;
  expect(positions()).toEqual(positions());
});

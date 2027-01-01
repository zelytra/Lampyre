import { isOpen, SIDES } from '../game/grid';
import { APOTHEM, SLIP_HALF, turnedBy } from './layout';
import { EDGE, floorOf, WALL } from './survey';

const room = { feature: 'gallery', slope: null, breaks: null } as const;
const all = Array.from({ length: 15 }, (_, index) => index + 1);

/** Whether the floor gets to the side `dir` of the tile. */
const reaches = (floor: ReturnType<typeof floorOf>, dir: number) => {
  const [dx, dz] = turnedBy(dir, [1, 0]);
  return floor.some((shape) => shape.some(([x, z]) => x * dx + z * dz > 0.999));
};

it.each(all)('opens the sides it says it does, and no other (%i)', (openings) => {
  for (const feature of ['gallery', 'squeeze'] as const) {
    const floor = floorOf({ ...room, feature, openings }, 7);
    for (const dir of SIDES) expect(reaches(floor, dir)).toBe(isOpen(openings, dir));
  }
});

it('meets the floor of the next tile, whatever the two of them are', () => {
  for (const seed of [1, 2, 3]) {
    const points = floorOf({ ...room, openings: 1 }, seed).flat();
    const edge = points.filter(([x]) => x > 0.999).map(([, z]) => z);
    expect(Math.max(...edge)).toBeCloseTo(EDGE);
    expect(Math.min(...edge)).toBeCloseTo(-EDGE);
  }
});

it('stays on the tile', () => {
  for (const [x, z] of floorOf({ ...room, openings: 15 }, 11).flat())
    expect(Math.max(Math.abs(x), Math.abs(z))).toBeLessThanOrEqual(1);
});

it('is the same on every screen, and different from one room to the next', () => {
  const draw = (seed: number) => floorOf({ ...room, openings: 5 }, seed);
  expect(draw(4)).toEqual(draw(4));
  expect(draw(4)).not.toEqual(draw(5));
});

it('draws a wall by the side of the tile, for the slip of its rope to go on with it', () => {
  const slip = 1 - SLIP_HALF / APOTHEM;
  expect(WALL.top).toBeGreaterThan(slip);
  expect(WALL.top).toBeLessThan(1);
  // Most of the wall is seen in front of the slip.
  expect(slip - WALL.foot).toBeGreaterThan(0.2);
});

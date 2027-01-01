import { APOTHEM, footing, groundAt, passage, prowlerSpot, standingSpot, steepAt } from './layout';

const apart = ([ax, az]: readonly number[], [bx, bz]: readonly number[]) =>
  Math.hypot(ax - bx, az - bz);

it('stands alone in the middle of a room', () => {
  expect(standingSpot(0, 1)).toEqual([0, 0]);
  expect(prowlerSpot(0, 1, false)).toEqual([0, 0]);
});

it.each([1, 2, 6])('leaves room for %i explorers next to a prowler', (total) => {
  for (let index = 0; index < total; index += 1) {
    const spot = standingSpot(index, total, true);
    expect(apart(spot, prowlerSpot(0, 1, true))).toBeGreaterThan(0.45);
    expect(Math.abs(spot[1])).toBeLessThan(APOTHEM - 0.15);
  }
});

it('keeps three prowlers of one room apart', () => {
  const spots = [0, 1, 2].map((index) => prowlerSpot(index, 3, false));
  expect(apart(spots[0], spots[1])).toBeGreaterThan(0.5);
  expect(apart(spots[1], spots[2])).toBeGreaterThan(0.5);
});

const WEST = 2;
const EAST = 0;
const ledge = { feature: 'ledge', slope: EAST } as const;
const slide = { feature: 'slide', slope: EAST } as const;

it('waits at the foot of a wall, or on top of it when that is where they came from', () => {
  expect(groundAt(ledge, footing([0, 0], ledge, WEST))).toBeLessThan(0);
  expect(groundAt(ledge, footing([0, 0], ledge, null))).toBeLessThan(0);
  expect(groundAt(ledge, footing([0, 0], ledge, EAST))).toBeGreaterThan(0.7);
});

it('ends up at the bottom of a slide, whichever way they came in', () => {
  const top = groundAt(slide, [-0.6, 0]);
  for (const side of [WEST, EAST, null])
    expect(groundAt(slide, footing([0, 0], slide, side))).toBeLessThan(top - 0.5);
});

it.each([0, 1, 2, 3])('has the same ground whichever way the room is turned (%i)', (slope) => {
  const turned = { feature: 'ledge', slope } as const;
  expect(groundAt(turned, footing([0.3, 0.2], turned, slope))).toBeCloseTo(
    groundAt(ledge, footing([0.3, 0.2], ledge, EAST)),
  );
});

it('is level everywhere else', () => {
  const spots = [-1, -0.3, 0.1, 0.9].map((x) => [x, 0.2] as const);
  for (const [x, z] of spots) {
    expect(groundAt({ feature: 'gallery', slope: null }, [x, z])).toBe(0);
    expect(steepAt({ feature: 'gallery', slope: null }, [x, z])).toBe(0);
  }
});

it('goes up a wall by its rope, which hangs in the middle', () => {
  const beyond = [2.2, 0.3] as const;
  const [x, z] = passage(ledge, [-0.5, 0.4], beyond);
  expect(z).toBeCloseTo(0);
  expect(steepAt(ledge, [x + 0.01, z])).toBeGreaterThan(5);
  const over = passage(ledge, [x, z], beyond);
  expect(over[1]).toBeCloseTo(0);
  expect(groundAt(ledge, over)).toBeGreaterThan(0.7);
  expect(passage(ledge, over, beyond)).toEqual(beyond);
});

it('goes straight where nothing is in the way', () => {
  expect(passage(ledge, [-0.5, 0.4], [-2.2, 0])).toEqual([-2.2, 0]);
  expect(passage({ feature: 'gallery', slope: null }, [0, 0], [2.2, 0.3])).toEqual([2.2, 0.3]);
  expect(passage(undefined, [0, 0], [2.2, 0.3])).toEqual([2.2, 0.3]);
});

it('keeps to its side of the wall to leave by a breach', () => {
  const [x, z] = passage(ledge, [-0.4, 0], [0.5, 2.2]);
  expect(groundAt(ledge, [x, 0])).toBeLessThan(0);
  expect(z).toBe(2.2);
});

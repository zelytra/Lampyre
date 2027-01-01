import {
  APOTHEM,
  cellAt,
  hop,
  onItsSide,
  prowlerSpot,
  standingSpot,
  toWorld,
  turnedBy,
} from './layout';

const apart = ([ax, az]: readonly number[], [bx, bz]: readonly number[]) =>
  Math.hypot(ax - bx, az - bz);

it('stands alone in the middle of a room', () => {
  expect(standingSpot(0, 1)).toEqual([0, 0]);
  expect(prowlerSpot(0, 1, false)).toEqual([0, 0]);
});

it.each([1, 2, 6])('leaves room for %i pawns in front of a prowler or a pile of rocks', (total) => {
  const spots = Array.from({ length: total }, (_, index) => standingSpot(index, total, true));
  spots.forEach((spot, index) => {
    expect(apart(spot, prowlerSpot(0, 1, true))).toBeGreaterThan(0.45);
    expect(Math.abs(spot[1])).toBeLessThan(APOTHEM - 0.15);
    for (const other of spots.slice(index + 1)) expect(apart(spot, other)).toBeGreaterThan(0.3);
  });
});

it('finds the room under a point', () => {
  const [x, , z] = toWorld({ x: 3, y: -2 });
  expect(cellAt(x + 0.9, z - 0.9)).toEqual({ x: 3, y: -2 });
});

it.each([
  [0, [0.5, 0.1]],
  [1, [-0.1, 0.5]],
  [2, [-0.5, -0.1]],
  [3, [0.1, -0.5]],
])('turns a spot drawn for the east by %i quarters', (dir, [x, z]) => {
  const spot = turnedBy(dir, [0.5, 0.1]);
  expect(spot[0]).toBeCloseTo(x);
  expect(spot[1]).toBeCloseTo(z);
});

it('carries a pawn in an arc, from where it stands to where it goes', () => {
  const [from, to] = [[0, 0, 0] as const, [2, 0, 1] as const];
  expect(hop(from, to, 0)).toEqual([0, 0, 0]);
  expect(hop(from, to, 1)).toEqual([2, 0, 1]);
  const [x, y] = hop(from, to, 0.5);
  expect(x).toBeCloseTo(1);
  expect(y).toBeGreaterThan(0.2);
  expect(hop(from, [0.1, 0, 0], 0.5)[1]).toBeLessThan(y);
});

const [EAST, WEST] = [0, 2];

it('waits under a wall, or over it when that is where the pawn came from', () => {
  const ledge = { feature: 'ledge', slope: EAST } as const;
  expect(onItsSide([0, 0], ledge, WEST)[0]).toBeLessThan(-0.3);
  expect(onItsSide([0, 0], ledge, null)[0]).toBeLessThan(-0.3);
  expect(onItsSide([0, 0], ledge, EAST)[0]).toBeGreaterThan(0.3);
  // Turned a quarter, the top of the wall is to the south.
  expect(onItsSide([0, 0], { feature: 'ledge', slope: 1 }, 1)[1]).toBeGreaterThan(0.3);
});

it('ends up at the bottom of a slide, whichever way the pawn came in', () => {
  const slide = { feature: 'slide', slope: EAST } as const;
  for (const side of [WEST, EAST, null])
    expect(onItsSide([0, 0], slide, side)[0]).toBeGreaterThan(0.3);
});

it('keeps its place anywhere else', () => {
  expect(onItsSide([0.5, 0.2], { feature: 'gallery', slope: null }, WEST)).toEqual([0.5, 0.2]);
});

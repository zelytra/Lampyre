import { neighbour, opposite, sideTowards, SIDES, wayTowards } from './grid';

test('a step and its opposite cancel out', () => {
  const origin = { x: 0, y: 0 };
  for (const dir of SIDES) {
    const there = neighbour(origin, dir);
    expect(neighbour(there, opposite(dir))).toEqual(origin);
    expect(sideTowards(origin, there)).toBe(dir);
  }
});

test('a far room is told by the sides that lead to it', () => {
  const way = wayTowards({ x: 1, y: 1 }, { x: 3, y: 0 });
  expect(way).toEqual([
    { dir: 0, steps: 2 },
    { dir: 3, steps: 1 },
  ]);
});

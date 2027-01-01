import { tile } from '../test/views';
import {
  connectedTiles,
  freeExits,
  neighbour,
  opposite,
  rotateOpenings,
  sideTowards,
  SIDES,
  wayTowards,
} from './grid';

const room = (x: number, y: number, openings: number) => tile({ pos: { x, y }, openings });

test('a step and its opposite cancel out', () => {
  const origin = { x: 0, y: 0 };
  for (const dir of SIDES) {
    const there = neighbour(origin, dir);
    expect(neighbour(there, opposite(dir))).toEqual(origin);
    expect(sideTowards(origin, there)).toBe(dir);
  }
});

test('turning openings four times brings them back', () => {
  expect(rotateOpenings(0b0011, 1)).toBe(0b0110);
  expect(rotateOpenings(0b1000, 1)).toBe(0b0001);
  expect(rotateOpenings(0b1101, 4)).toBe(0b1101);
});

test('two rooms are connected only when both open on each other', () => {
  const west = room(0, 0, 0b0001);
  expect(connectedTiles([west, room(1, 0, 0b0100)], west.pos)).toHaveLength(1);
  expect(connectedTiles([west, room(1, 0, 0b0001)], west.pos)).toHaveLength(0);
});

test('a free exit opens on a place where there is no room yet', () => {
  const middle = room(0, 0, 0b0111);
  const exits = freeExits([middle, room(1, 0, 0b0001)], middle.pos);
  expect(exits).toEqual([
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ]);
});

test('a far room is told by the sides that lead to it', () => {
  const way = wayTowards({ x: 1, y: 1 }, { x: 3, y: 0 });
  expect(way).toEqual([
    { dir: 0, steps: 2 },
    { dir: 3, steps: 1 },
  ]);
});

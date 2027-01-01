import type { Tile } from '../protocol/Tile';
import { slipsOf } from './slips';

const room = (x: number, changes: Partial<Tile> = {}): Tile => ({
  pos: { x, y: 0 },
  feature: 'gallery',
  openings: 15,
  blasted: 0,
  slope: null,
  breaks: null,
  flooded: false,
  rubble: false,
  roped: false,
  ...changes,
});
const [EAST, WEST] = [0, 2];

test('a breach is one small tile between the two rooms it links', () => {
  const slips = slipsOf([room(0, { blasted: 1 << EAST }), room(1, { blasted: 1 << WEST })]);
  expect(slips).toEqual([{ kind: 'breach', at: { x: 0, y: 0 }, dir: EAST }]);
});

test('a breach keeps its place when the room behind it is found', () => {
  const [alone] = slipsOf([room(1, { blasted: 1 << WEST })]);
  expect(alone).toEqual({ kind: 'breach', at: { x: 0, y: 0 }, dir: EAST });
});

test('a rope hangs between a ledge and the room over its wall', () => {
  const ledge = room(0, { feature: 'ledge', slope: EAST, roped: true });
  expect(slipsOf([ledge])).toEqual([{ kind: 'rope', at: { x: 0, y: 0 }, dir: EAST, on: 'ledge' }]);
});

test('a rope hangs between a slide and the room it came down from', () => {
  const slide = room(0, { feature: 'slide', slope: EAST, roped: true });
  expect(slipsOf([slide])).toEqual([{ kind: 'rope', at: { x: 0, y: 0 }, dir: WEST, on: 'slide' }]);
});

test('there is none where nothing has been laid', () => {
  expect(slipsOf([room(0), room(1, { feature: 'ledge', slope: EAST })])).toEqual([]);
});

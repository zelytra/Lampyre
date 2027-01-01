import { explorer, tile, view } from '../test/views';
import { dangersHere } from './selectors';

const EAST = { x: 1, y: 0 };
const basin = tile({ pos: EAST, feature: 'basin' });
const flood = { at: EAST, echo: 'flood', shielded: false } as const;

test('a basin is a danger for who stands in it, not for their neighbour', () => {
  const tiles = [tile(), basin];
  const inside = view({ tiles, threats: [flood], explorers: [explorer({ pos: EAST })] });
  expect(dangersHere(inside)).toEqual(['flood']);
  expect(dangersHere(view({ tiles, threats: [flood] }))).toEqual([]);
});

test('a lantern and the right role both take the danger away', () => {
  const tiles = [tile(), basin];
  const shielded = { ...flood, shielded: true };
  const explorers = [explorer({ pos: EAST })];
  expect(dangersHere(view({ tiles, threats: [shielded], explorers }))).toEqual([]);
  const dowser = [explorer({ pos: EAST, role: 'dowser' })];
  expect(dangersHere(view({ tiles, threats: [flood], explorers: dowser }))).toEqual([]);
});

test('spores reach a connected room', () => {
  const tiles = [tile(), tile({ pos: EAST, feature: 'spores' })];
  const threats = [{ at: EAST, echo: 'spores', shielded: false } as const];
  expect(dangersHere(view({ tiles, threats }))).toEqual(['spores']);
});

test('a draft only hurts once the oil is gone', () => {
  expect(dangersHere(view({ oil: 1 }))).toEqual([]);
  expect(dangersHere(view({ oil: 0 }))).toEqual(['draft']);
});

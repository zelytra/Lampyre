import { Vector3 } from 'three';
import { turn, walk } from './motion';

it('walks at a steady pace and stops where it is going', () => {
  const point = new Vector3(0, 0, 0);
  expect(walk(point, [1, 0, 0], 2, 0.1)).toBeCloseTo(0.8);
  expect(point.x).toBeCloseTo(0.2);
  expect(walk(point, [1, 0, 0], 2, 10)).toBe(0);
  expect(point.x).toBe(1);
});

it('hurries when it has fallen rooms behind', () => {
  const point = new Vector3(0, 0, 0);
  walk(point, [10, 0, 0], 2, 0.1);
  expect(point.x).toBeGreaterThan(0.2);
});

it('turns by the short way round', () => {
  const [almostBack, justPast] = [3, -3];
  const next = turn(almostBack, justPast, 5, 0.05);
  expect(next).toBeGreaterThan(almostBack);
  expect(next).toBeLessThan(almostBack + 0.3);
});

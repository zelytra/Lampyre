import { Vector3 } from 'three';
import { tile } from '../test/views';
import { travel, turn, walk } from './motion';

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

describe('across a wall', () => {
  const tiles = [
    tile({ feature: 'ledge', slope: 0, openings: 0b0101 }),
    tile({ pos: { x: 1, y: 0 }, openings: 0b0100 }),
  ];
  const beyond = [2.2, 0, 0];

  it('climbs the rope, in more time than it takes to walk', () => {
    const point = new Vector3(-0.4, -0.12, 0.3);
    const steps: number[] = [];
    let seconds = 0;
    while (travel(point, beyond, tiles, 2.5, 0.02).left > 0 && seconds < 9) {
      seconds += 0.02;
      const { grade } = travel(point.clone(), beyond, tiles, 2.5, 0);
      if (grade > 0) steps.push(point.z);
    }
    expect(point.x).toBeCloseTo(2.2);
    expect(seconds).toBeGreaterThan(1.5);
    expect(seconds).toBeLessThan(4);
    expect(steps.length).toBeGreaterThan(20);
    for (const aside of steps) expect(aside).toBeCloseTo(0);
  });

  it('knows a way down from a way up', () => {
    const middle = new Vector3(0.11, 0, 0);
    expect(travel(middle.clone(), beyond, tiles, 2.5, 0).grade).toBeGreaterThan(0);
    expect(travel(middle.clone(), [-2.2, 0, 0], tiles, 2.5, 0).grade).toBeLessThan(0);
  });
});

describe('through a crevice', () => {
  const tiles = [
    tile({ feature: 'squeeze', openings: 0b0101 }),
    tile({ pos: { x: 1, y: 0 }, openings: 0b0100 }),
  ];
  const beyond = [2.2, 0, 0];

  it('goes sideways, in more time than it takes to walk', () => {
    const point = new Vector3(-1, 0, 0);
    let seconds = 0;
    while (travel(point, beyond, tiles, 2.5, 0.02).left > 0 && seconds < 9) seconds += 0.02;
    expect(point.x).toBeCloseTo(2.2);
    expect(seconds).toBeGreaterThan(2);
    expect(seconds).toBeLessThan(4);
  });

  it('looks the same way, whichever end one goes to', () => {
    const middle = new Vector3(0, 0, -0.05);
    const asideTo = (to: number[]) => travel(middle.clone(), to, tiles, 2.5, 0).aside;
    expect(asideTo(beyond)).toBe(1);
    expect(asideTo([-2.2, 0, 0])).toBe(-1);
  });

  it('is over as soon as one is out of it', () => {
    expect(travel(new Vector3(1.6, 0, 0), beyond, tiles, 2.5, 0).aside).toBe(0);
  });

  it('does not stop what goes over it', () => {
    const point = new Vector3(0, 0.8, -0.5);
    expect(travel(point, [0.5, 0.8, -0.5], tiles, 2.5, 0.1, true).aside).toBe(0);
    expect(point.x).toBeCloseTo(0.25);
    expect(point.z).toBeCloseTo(-0.5);
  });
});

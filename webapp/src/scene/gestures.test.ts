import type { Event } from '../protocol/Event';
import { explorer, tile, view } from '../test/views';
import { gestureOf, headingTo, prowlerMoveOf, restOf } from './gestures';

const here = { x: 0, y: 0 };
const east = { x: 1, y: 0 };

describe('a gesture', () => {
  const two = view({
    explorers: [
      explorer({ seat: 0, role: 'geologist' }),
      explorer({ seat: 1, role: 'rescuer', status: 'down' }),
    ],
    prowlers: [{ id: 4, pos: east, dazed: true }],
  });

  it.each<[string, Event, object]>([
    ['whoever draws a room', { type: 'tileDrawn' }, { seat: 0, move: 'Tap' }],
    [
      'whoever is hurt',
      { type: 'breathLost', seat: 1, breath: 1, cause: 'tremor' },
      { seat: 1, move: 'Hurt' },
    ],
    [
      'whoever heals, not who is healed',
      { type: 'breathGained', seat: 1, breath: 1 },
      { seat: 0, move: 'Tend' },
    ],
    [
      'whoever clears, towards the rubble',
      { type: 'cleared', at: east },
      { move: 'Strike', towards: east },
    ],
    [
      'whoever stuns, towards the prowler',
      { type: 'prowlerDazed', id: 4 },
      { move: 'Emit', towards: east },
    ],
  ])('is made by %s', (_, event, expected) => {
    expect(gestureOf(event, two)).toMatchObject(expected);
  });

  it('is made with bare hands by whoever has no tool for it', () => {
    const rescue = view({ explorers: [explorer({ role: 'rescuer' })] });
    expect(gestureOf({ type: 'cleared', at: east }, rescue)).toMatchObject({ move: 'Dig' });
  });

  it('is made by nobody when the pit acts', () => {
    expect(gestureOf({ type: 'flooded', at: here }, two)).toBeNull();
  });
});

describe('at rest', () => {
  const flooded = view({ tiles: [tile({ feature: 'basin', flooded: true })] });
  const out = view({ outcome: { type: 'victory', medal: 'silver', out: [0], lost: [1] } });

  it.each([
    ['breathes', restOf(explorer(), view(), false), 'Idle'],
    ['runs to another room', restOf(explorer(), view(), true), 'Run'],
    ['swims into deep water', restOf(explorer(), flooded, true), 'Swim'],
    ['stays crouched while hidden', restOf(explorer({ hidden: true }), view(), false), 'Hidden'],
    ['lies down', restOf(explorer({ status: 'down', hidden: true }), view(), true), 'Down'],
    ['is carried off', restOf(explorer({ status: 'taken' }), view(), true), 'Taken'],
    ['cheers once out', restOf(explorer(), out, false), 'Cheer'],
    ['does not cheer when left behind', restOf(explorer({ seat: 1 }), out, false), 'Idle'],
  ])('an explorer %s', (_, move, expected) => {
    expect(move).toBe(expected);
  });
});

describe('a prowler', () => {
  const prowler = { id: 2, pos: east, dazed: false };
  const prey = [explorer({ seat: 0, pos: here }), explorer({ seat: 1, pos: east })];
  const bitten = (seat: number, cause: 'prowler' | 'flood'): Event => ({
    type: 'breathLost',
    seat,
    breath: 0,
    cause,
  });

  it.each<[string, Event, string | null]>([
    ['comes out', { type: 'prowlerSpawned', prowler }, 'Emerge'],
    ['goes back under', { type: 'prowlerLeft', id: 2 }, 'Leave'],
    ['strikes whoever shares its room', bitten(1, 'prowler'), 'Strike'],
    ['leaves alone whoever is elsewhere', bitten(0, 'prowler'), null],
    ['has nothing to do with the water', bitten(1, 'flood'), null],
    ['is not another one', { type: 'prowlerLeft', id: 3 }, null],
  ])('%s', (_, event, expected) => {
    expect(prowlerMoveOf(event, prowler, prey)).toBe(expected);
  });
});

it('looks towards another room, and nowhere on the spot', () => {
  expect(headingTo(here, east)).toBeCloseTo(Math.PI / 2);
  expect(headingTo(here, { x: 0, y: 1 })).toBeCloseTo(0);
  expect(headingTo(here, here)).toBeNull();
  expect(headingTo(here, null)).toBeNull();
});

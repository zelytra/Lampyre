import { explorer, option, view } from '../test/views';
import { dangersHere, groupOptions, phaseOf } from './selectors';
import type { Event } from '../protocol/Event';

const HERE = { x: 0, y: 0 };
const flood = { at: HERE, echo: 'flood', certain: false, seats: [1] } as const;
const hunt = { at: HERE, echo: 'prowl', certain: true, seats: [0, 1] } as const;

test('only what the server says would strike the one who plays is a danger', () => {
  const threats = [
    { ...flood, seats: [1] },
    { ...hunt, seats: [0, 1] },
  ];
  const explorers = [explorer(), explorer({ seat: 1, role: 'timberer' })];
  const first = view({ explorers, threats });
  expect(dangersHere(first)).toEqual([threats[1]]);
  const second = view({ explorers, threats, turn: { ...first.turn, seat: 1 } });
  expect(dangersHere(second)).toEqual(threats);
});

test('the actions are sorted by where they happen', () => {
  const at = { x: 1, y: 0 };
  const draw = [option({ type: 'reveal' }), option({ type: 'explore' })];
  const around = [
    option({ type: 'move', to: at }),
    option({ type: 'swim', to: at }),
    option({ type: 'squeeze', to: at }),
    option({ type: 'run', to: at }),
    option({ type: 'clear', at }),
    option({ type: 'whistle', prowler: 0 }),
  ];
  const here = [
    option({ type: 'heal', seat: 0 }),
    option({ type: 'rope' }),
    option({ type: 'hide' }),
    option({ type: 'blast', side: 2 }),
    option({ type: 'exert' }),
  ];
  const end = option({ type: 'endTurn' });
  expect(groupOptions([...around, ...draw, ...here, end])).toEqual({
    unknown: draw,
    targeted: around,
    standing: here,
    end,
  });
});

test('the phase of the round follows the events', () => {
  const phase = (...events: Event[]) => phaseOf(events.map((event, id) => ({ id, event })));
  const turn: Event = { type: 'turnStarted', seat: 0 };
  const prowler: Event = { type: 'prowlerMoved', id: 0, to: HERE };
  const card: Event = { type: 'echoDrawn', card: { echo: 'prowl', twice: false } };
  expect(phase()).toBe('act');
  expect(phase(turn, { type: 'moved', seat: 0, to: HERE })).toBe('act');
  expect(phase(turn, prowler)).toBe('hunt');
  expect(phase(turn, prowler, card)).toBe('danger');
  expect(phase(turn, card, prowler), 'the card sends them too').toBe('danger');
  expect(phase(turn, prowler, card, { type: 'roundStarted', round: 2, first: 1 }, turn)).toBe(
    'act',
  );
});

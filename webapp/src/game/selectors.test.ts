import { explorer, option, view } from '../test/views';
import { activeExplorer, dangersHere, groupOptions, phaseOf } from './selectors';
import type { Event } from '../protocol/Event';

const HERE = { x: 0, y: 0 };
const flood = { at: HERE, echo: 'flood' as const, certain: false, seats: [1] };
const hunt = { at: HERE, echo: 'prowl' as const, certain: true, seats: [0, 1] };

test('only what the server says would strike the one who plays is a danger', () => {
  const threats = [
    { ...flood, seats: [1] },
    { ...hunt, seats: [0, 1] },
  ];
  const explorers = [explorer(), explorer({ seat: 1, role: 'engineer' })];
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
    option({ type: 'repel', prowler: 0 }),
    option({ type: 'sprint', to: at }),
    option({ type: 'surface', at }),
  ];
  const here = [
    option({ type: 'heal', seat: 0 }),
    option({ type: 'rope' }),
    option({ type: 'hide' }),
    option({ type: 'blast', side: 2 }),
    option({ type: 'exert' }),
    option({ type: 'dive' }),
    option({ type: 'order', seat: 1 }),
  ];
  const end = option({ type: 'endTurn' });
  expect(groupOptions([...around, ...draw, ...here, end])).toEqual({
    unknown: draw,
    targeted: around,
    standing: here,
    end,
  });
});

test('an order makes somebody else act, who can only let it go', () => {
  const explorers = [explorer({ role: 'leader' }), explorer({ seat: 1, role: 'medic' })];
  const decline = option({ type: 'decline' });
  const turn = { ...view().turn, ordered: 1 };
  const threats = [flood];
  const state = view({ explorers, turn, threats, options: [decline] });
  expect(activeExplorer(state)).toBe(explorers[1]);
  expect(dangersHere(state)).toEqual(threats);
  expect(groupOptions(state.options)).toMatchObject({ standing: [], end: decline });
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

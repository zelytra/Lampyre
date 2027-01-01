import { lobby, view } from '../test/views';
import { useGame } from './store';

beforeEach(() => {
  vi.useFakeTimers();
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: view() });
});

afterEach(() => vi.useRealTimers());

const state = () => useGame.getState();

test('events are played one by one, then the server has the last word', async () => {
  const after = view({ cardsLeft: 19, spores: true, card: { echo: 'spores', twice: false } });
  const events = [
    { type: 'echoDrawn', card: { echo: 'spores', twice: false } },
    { type: 'sporesReleased' },
  ] as const;
  state().receive({ type: 'update', events: [...events], view: after });
  expect(state().busy).toBe(true);
  expect(state().shown).toMatchObject({ cardsLeft: 19, spores: false });
  await vi.runAllTimersAsync();
  expect(state().shown).toEqual(after);
  expect(state().busy).toBe(false);
  expect(state().journal.map(({ event }) => event)).toEqual(events);
});

test('a snapshot received after a cut replaces what was being played', async () => {
  const stale = view({ spores: true });
  state().receive({ type: 'update', events: [{ type: 'sporesReleased' }], view: stale });
  const fresh = view({ cardsLeft: 7 });
  state().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: fresh });
  await vi.runAllTimersAsync();
  expect(state().shown).toEqual(fresh);
  expect(state().busy).toBe(false);
});

test('where a teammate holds the room is kept until it is placed', async () => {
  const hold = { offer: 0, at: { x: 0, y: 1 }, rotation: 2 };
  const drawn = view({ pending: { enter: false, offers: [] } });
  state().receive({ type: 'update', events: [{ type: 'tileDrawn' }], view: drawn });
  // It may arrive while the draw is still being played.
  state().receive({ type: 'held', hold });
  await vi.runAllTimersAsync();
  expect(state().held).toEqual(hold);
  state().receive({ type: 'update', events: [], view: view() });
  await vi.runAllTimersAsync();
  expect(state().held).toBeNull();
});

test('a room held after other updates waits for its turn', async () => {
  const hold = { offer: 0, at: { x: 0, y: 1 }, rotation: 2 };
  const drawn = view({ pending: { enter: false, offers: [] } });
  state().receive({ type: 'update', events: [{ type: 'sporesReleased' }], view: view() });
  state().receive({ type: 'update', events: [{ type: 'tileDrawn' }], view: drawn });
  state().receive({ type: 'held', hold });
  expect(state().held).toBeNull();
  await vi.runAllTimersAsync();
  expect(state().held).toEqual(hold);
});

test('going back to the camp clears the board', () => {
  state().receive({ type: 'lobby', lobby: lobby({ phase: 'gathering' }) });
  expect(state().shown).toBeNull();
});

import { lobby, view } from '../test/views';
import { useGame } from './store';

beforeEach(() => {
  vi.useFakeTimers();
  useGame.getState().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: view() });
});

afterEach(() => vi.useRealTimers());

const state = () => useGame.getState();

test('events are played one by one, then the server has the last word', async () => {
  const after = view({ oil: 1, lanterns: 4 });
  const events = [
    { type: 'oilBurned', oil: 2 },
    { type: 'oilLost', oil: 1 },
  ] as const;
  state().receive({ type: 'update', events: [...events], view: after });
  expect(state().busy).toBe(true);
  expect(state().shown?.oil).toBe(2);
  await vi.runAllTimersAsync();
  expect(state().shown).toEqual(after);
  expect(state().busy).toBe(false);
  expect(state().journal.map(({ event }) => event)).toEqual(events);
});

test('a snapshot received after a cut replaces what was being played', async () => {
  const stale = view({ oil: 2 });
  state().receive({ type: 'update', events: [{ type: 'oilBurned', oil: 2 }], view: stale });
  const fresh = view({ oil: 0 });
  state().receive({ type: 'welcome', seat: 0, lobby: lobby(), game: fresh });
  await vi.runAllTimersAsync();
  expect(state().shown).toEqual(fresh);
  expect(state().busy).toBe(false);
});

test('going back to the camp clears the board', () => {
  state().receive({ type: 'lobby', lobby: lobby({ phase: 'gathering' }) });
  expect(state().shown).toBeNull();
});

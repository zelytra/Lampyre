import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import transcript from '../test/transcript.json';
import { applyEvent } from './playback';

/** A game recorded by `cargo run --example transcript`, with one view every few steps. */
const steps = transcript as unknown as { events: Event[]; view: GameView | null }[];

/** What is drawn. The rest (options, threats, pending room) only comes with the view. */
const board = ({ tiles, explorers, prowlers, oil, lanterns, echo, vigil, outcome }: GameView) => ({
  tiles,
  explorers,
  prowlers,
  oil,
  lanterns,
  echo,
  vigil,
  outcome,
});

test('the recorded game shows every kind of event', () => {
  const seen = new Set(steps.flatMap(({ events }) => events.map(({ type }) => type)));
  for (const type of [
    'moved',
    'tilePlaced',
    'lanternPlaced',
    'lanternSpent',
    'hearthLit',
    'cleared',
    'shored',
    'breathGained',
    'breathLost',
    'downed',
    'oilBurned',
    'oilLost',
    'drained',
    'flooded',
    'collapsed',
    'sporesReleased',
    'prowlerSpawned',
    'prowlerMoved',
    'prowlerDazed',
    'prowlerRecovered',
    'vigilPassed',
    'ended',
  ]) {
    expect(seen).toContain(type);
  }
});

test('playing the events leads to the board of the server', () => {
  let shown = steps[0].view!;
  for (const [index, { events, view }] of steps.entries()) {
    shown = events.reduce(applyEvent, shown);
    if (view) expect(board(shown), `step ${index}`).toEqual(board(view));
  }
});

import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import transcript from '../test/transcript.json';
import { explorer, tile, view } from '../test/views';
import { applyEvent, durationOf } from './playback';

/** A game recorded by `cargo run --example transcript`, with one view every few steps. */
const steps = transcript as unknown as { events: Event[]; view: GameView | null }[];

/** What is drawn. The rest (options, threats, pending room) only comes with the view. */
const board = (view: GameView) => ({
  tiles: view.tiles,
  // How many rounds in a row somebody has hidden is the server's business.
  explorers: view.explorers.map((explorer) => ({ ...explorer, hiding: 0 })),
  prowlers: view.prowlers,
  kept: view.kept,
  card: view.card,
  cardsLeft: view.cardsLeft,
  spores: view.spores,
  charges: view.charges,
  redraws: view.redraws,
  round: view.turn.round,
  first: view.turn.first,
  seat: view.turn.seat,
  ordered: view.turn.ordered,
  led: view.turn.led,
  outcome: view.outcome,
});

test('the recorded game shows every kind of event', () => {
  const seen = new Set(steps.flatMap(({ events }) => events.map(({ type }) => type)));
  for (const type of [
    'roundStarted',
    'turnStarted',
    'moved',
    'rolled',
    'breathLost',
    'breathGained',
    'downed',
    'exerted',
    'hidden',
    'tilePlaced',
    'tileKept',
    'cleared',
    'roped',
    'blasted',
    'echoDrawn',
    'flooded',
    'rumbled',
    'collapsed',
    'sporesReleased',
    'sporesSettled',
    'prowlerSpawned',
    'prowlerMoved',
    'prowlerLeft',
    'prowlerRepelled',
    'tileRefused',
    'ordered',
    'orderOver',
    'dived',
    'surfaced',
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

it.each(['ledge', 'slide', 'squeeze'] as const)('leaves time to cross a %s', (feature) => {
  const [here, east] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];
  const moved: Event = { type: 'moved', seat: 0, to: east };
  const between = (from: typeof feature | 'gallery', to: typeof feature | 'gallery') =>
    durationOf(
      moved,
      view({
        explorers: [explorer({ pos: here })],
        tiles: [tile({ feature: from }), tile({ pos: east, feature: to })],
      }),
    );
  const flat = between('gallery', 'gallery');
  expect(between(feature, 'gallery')).toBeGreaterThan(flat);
  expect(between('gallery', feature)).toBeGreaterThan(flat);
});

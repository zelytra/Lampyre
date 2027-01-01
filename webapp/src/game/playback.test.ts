import type { Event } from '../protocol/Event';
import type { GameView } from '../protocol/GameView';
import transcript from '../test/transcript.json';
import { applyEvent } from './playback';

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

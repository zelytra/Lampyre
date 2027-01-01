import type { Cell } from '../protocol/Cell';
import type { Event } from '../protocol/Event';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Prowler } from '../protocol/Prowler';
import type { Tile } from '../protocol/Tile';
import { neighbour, opposite, sameCell, sideTowards, tileAt } from './grid';
import { activeExplorer } from './selectors';

const patchTile = (view: GameView, at: Cell, patch: (tile: Tile) => Partial<Tile>): GameView => ({
  ...view,
  tiles: view.tiles.map((tile) => (sameCell(tile.pos, at) ? { ...tile, ...patch(tile) } : tile)),
});

const patchExplorer = (view: GameView, seat: number, patch: Partial<Explorer>): GameView => ({
  ...view,
  explorers: view.explorers.map((e) => (e.seat === seat ? { ...e, ...patch } : e)),
});

const patchProwler = (view: GameView, id: number, patch: Partial<Prowler>): GameView => ({
  ...view,
  prowlers: view.prowlers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
});

const openSide = (side: number) => (tile: Tile) => ({
  openings: tile.openings | (1 << side),
  blasted: tile.blasted | (1 << side),
});

const explorerAt = (view: GameView, seat: number) => view.explorers.find((e) => e.seat === seat);

/**
 * The board once `event` has happened. Playing every event of an update on the previous view
 * gives the board of the next one, which `playback.test.ts` checks on a recorded game.
 */
export function applyEvent(view: GameView, event: Event): GameView {
  switch (event.type) {
    case 'roundStarted':
      return {
        ...view,
        turn: { ...view.turn, round: event.round, first: event.first },
        explorers: view.explorers.map((explorer) => ({ ...explorer, hidden: false })),
      };
    case 'turnStarted':
      return {
        ...view,
        turn: {
          ...view.turn,
          seat: event.seat,
          exerted: false,
          hid: false,
          ordered: null,
          led: false,
        },
      };
    case 'ordered':
      return { ...view, turn: { ...view.turn, ordered: event.seat, led: true } };
    case 'orderOver':
      return { ...view, turn: { ...view.turn, ordered: null } };
    case 'moved': {
      const from = explorerAt(view, event.seat)?.pos;
      const side = from ? sideTowards(event.to, from) : -1;
      const entered = { pos: event.to, side: side < 0 ? null : side };
      return patchExplorer(view, event.seat, entered);
    }
    case 'breathGained':
      return patchExplorer(view, event.seat, { breath: event.breath, status: 'standing' });
    case 'breathLost':
      return patchExplorer(view, event.seat, { breath: event.breath });
    case 'downed':
      return patchExplorer(view, event.seat, { status: 'down', hidden: false });
    case 'taken':
      return patchExplorer(view, event.seat, { status: 'taken' });
    case 'hidden':
      return patchExplorer(view, event.seat, { hidden: true });
    case 'dived':
      return patchExplorer(view, event.seat, { status: 'diving' });
    case 'surfaced':
      return patchExplorer(view, event.seat, { status: 'standing', pos: event.at, side: null });
    case 'exerted':
      return { ...view, turn: { ...view.turn, exerted: true } };
    case 'tileDrawn':
      // The geologist chooses between the room drawn and the one kept: both are in hand.
      return activeExplorer(view)?.role === 'geologist' ? { ...view, kept: null } : view;
    case 'tileRefused':
      return { ...view, redraws: view.redraws - 1 };
    case 'tileKept':
      return { ...view, kept: event.room };
    case 'tilePlaced':
      return { ...view, pending: null, tiles: [...view.tiles, event.tile] };
    case 'cleared':
      return patchTile(view, event.at, () => ({ rubble: false }));
    case 'roped':
      return patchTile(view, event.at, () => ({ roped: true }));
    case 'blasted': {
      const { at, side } = event;
      const opened = patchTile(view, at, openSide(side));
      const both = patchTile(opened, neighbour(at, side), openSide(opposite(side)));
      return { ...both, charges: view.charges - 1 };
    }
    case 'echoDrawn':
      return { ...view, card: event.card, cardsLeft: Math.max(view.cardsLeft - 1, 0) };
    case 'flooded':
      return patchTile(view, event.at, () => ({ flooded: true }));
    case 'collapsed':
      return patchTile(view, event.at, () => ({ rubble: true }));
    case 'sporesReleased':
      return { ...view, spores: true };
    case 'sporesSettled':
      return { ...view, spores: false };
    case 'prowlerSpawned':
      return { ...view, prowlers: [...view.prowlers, event.prowler] };
    case 'prowlerMoved':
      return patchProwler(view, event.id, { pos: event.to });
    case 'prowlerLeft':
    case 'prowlerRepelled':
      return { ...view, prowlers: view.prowlers.filter(({ id }) => id !== event.id) };
    case 'ended':
      return { ...view, outcome: event.outcome };
    case 'rolled':
    case 'rumbled':
    case 'tileDiscarded':
      return view;
  }
}

/** How long, in milliseconds, an event holds the stage of `view` before the next one. */
export function durationOf(event: Event, view: GameView | null): number {
  switch (event.type) {
    case 'echoDrawn':
      return 2600;
    case 'rumbled':
      return 1500;
    case 'rolled':
      // Everybody rolls in a tremor: each of them has to be quick.
      return event.test === 'tremor' ? 900 : 1250;
    case 'roundStarted':
      return 1100;
    case 'sporesReleased':
    case 'prowlerLeft':
    case 'prowlerRepelled':
    case 'dived':
    case 'blasted':
    case 'downed':
    case 'taken':
      return 900;
    // Several may come in a row, one for each room.
    case 'collapsed':
    case 'flooded':
      return 500;
    case 'breathLost':
      return 650;
    // As long as it takes to go from one room to the next: some are not crossed at a run.
    case 'moved': {
      const from = view && explorerAt(view, event.seat)?.pos;
      const slow = [from, event.to].some((at) => {
        const feature = at && view && tileAt(view.tiles, at)?.feature;
        return feature === 'ledge' || feature === 'slide' || feature === 'squeeze';
      });
      return slow ? 1500 : 760;
    }
    case 'prowlerMoved':
      return 850;
    case 'prowlerSpawned':
    case 'surfaced':
      return 1350;
    case 'ordered':
    case 'tileRefused':
      return 700;
    case 'tilePlaced':
    case 'turnStarted':
      return 550;
    default:
      return 250;
  }
}

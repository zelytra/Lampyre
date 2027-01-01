import type { Event } from '../protocol/Event';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Cell } from '../protocol/Cell';
import type { Prowler } from '../protocol/Prowler';
import type { Tile } from '../protocol/Tile';
import { sameCell } from './grid';

const patchTile = (view: GameView, at: Cell, patch: Partial<Tile>): GameView => ({
  ...view,
  tiles: view.tiles.map((tile) => (sameCell(tile.pos, at) ? { ...tile, ...patch } : tile)),
});

const patchExplorer = (view: GameView, seat: number, patch: Partial<Explorer>): GameView => ({
  ...view,
  explorers: view.explorers.map((e) => (e.seat === seat ? { ...e, ...patch } : e)),
});

const patchProwler = (view: GameView, id: number, patch: Partial<Prowler>): GameView => ({
  ...view,
  prowlers: view.prowlers.map((p) => (p.id === id ? { ...p, ...patch } : p)),
});

/**
 * The board once `event` has happened. Playing every event of an update on the previous view
 * gives the board of the next one, which `playback.test.ts` checks on a recorded game.
 */
export function applyEvent(view: GameView, event: Event): GameView {
  switch (event.type) {
    case 'turnStarted':
      return { ...view, turn: { ...view.turn, seat: event.seat } };
    case 'moved':
      return patchExplorer(view, event.seat, { pos: event.to });
    case 'tilePlaced':
      return { ...view, pending: null, tiles: [...view.tiles, event.tile] };
    case 'lanternPlaced':
      return { ...patchTile(view, event.at, { lantern: true }), lanterns: view.lanterns - 1 };
    case 'lanternTaken':
    case 'lanternSpent':
      return { ...patchTile(view, event.at, { lantern: false }), lanterns: view.lanterns + 1 };
    case 'hearthLit': {
      const hadLantern = view.tiles.some((t) => sameCell(t.pos, event.at) && t.lantern);
      return {
        ...patchTile(view, event.at, { burning: true, lantern: false }),
        lanterns: view.lanterns + (hadLantern ? 1 : 0),
      };
    }
    case 'cleared':
      return patchTile(view, event.at, { rubble: false });
    case 'shored':
      return patchTile(view, event.at, { shored: true });
    case 'breathGained':
      return patchExplorer(view, event.seat, { breath: event.breath, status: 'standing' });
    case 'breathLost':
      return patchExplorer(view, event.seat, { breath: event.breath });
    case 'downed':
      return patchExplorer(view, event.seat, { status: 'down' });
    case 'ascended':
      return patchExplorer(view, event.seat, { status: 'ascended' });
    case 'oilBurned':
    case 'oilLost':
      return { ...view, oil: event.oil };
    case 'drained':
      return { ...view, tiles: view.tiles.map((tile) => ({ ...tile, flooded: false })) };
    case 'flooded':
      return patchTile(view, event.at, { flooded: true });
    case 'collapsed':
      return patchTile(view, event.at, { rubble: true });
    case 'prowlerSpawned':
      return {
        ...view,
        prowlers: [...view.prowlers, { id: event.id, pos: event.at, dazed: false }],
      };
    case 'prowlerMoved':
      return patchProwler(view, event.id, { pos: event.to });
    case 'prowlerDazed':
      return patchProwler(view, event.id, { dazed: true });
    case 'prowlerRecovered':
      return patchProwler(view, event.id, { dazed: false });
    case 'echoDrawn':
      return { ...view, echo: event.echo };
    case 'vigilPassed':
      return { ...view, vigil: event.vigil };
    case 'ended':
      return { ...view, outcome: event.outcome };
    case 'tileDrawn':
    case 'sporesReleased':
    case 'prowlerStruck':
      return view;
  }
}

/** How long, in milliseconds, an event holds the stage before the next one. */
export function durationOf(event: Event): number {
  switch (event.type) {
    case 'echoDrawn':
      return 2600;
    case 'vigilPassed':
      return 1700;
    case 'hearthLit':
      return 1500;
    case 'collapsed':
    case 'sporesReleased':
      return 1000;
    case 'flooded':
    case 'prowlerSpawned':
    case 'prowlerStruck':
    case 'downed':
    case 'ascended':
      return 850;
    case 'lanternSpent':
    case 'breathLost':
      return 650;
    case 'tilePlaced':
    case 'moved':
    case 'prowlerMoved':
    case 'drained':
    case 'turnStarted':
      return 550;
    default:
      return 250;
  }
}

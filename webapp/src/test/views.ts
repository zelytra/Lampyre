import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Lobby } from '../protocol/Lobby';
import type { Tile } from '../protocol/Tile';

export const tile = (patch: Partial<Tile> = {}): Tile => ({
  pos: { x: 0, y: 0 },
  feature: 'lift',
  openings: 0b1111,
  lantern: false,
  flooded: false,
  rubble: false,
  shored: false,
  burning: false,
  ...patch,
});

export const explorer = (patch: Partial<Explorer> = {}): Explorer => ({
  seat: 0,
  name: 'Ada',
  role: 'whistler',
  pos: { x: 0, y: 0 },
  breath: 3,
  maxBreath: 3,
  status: 'standing',
  ...patch,
});

export const view = (patch: Partial<GameView> = {}): GameView => ({
  tiles: [tile()],
  roomsLeft: 64,
  rooms: 64,
  skylightAmongLast: 5,
  explorers: [explorer()],
  prowlers: [],
  turn: { seat: 0, actions: 2, oilBurned: false, lanternPlaced: false },
  pending: null,
  echo: null,
  echoesLeft: 16,
  vigil: 1,
  vigils: 2,
  oil: 3,
  lanterns: 5,
  outcome: null,
  options: [{ action: { type: 'endTurn' }, cost: 0, blocked: null, risk: null }],
  threats: [],
  advice: null,
  ...patch,
});

export const lobby = (patch: Partial<Lobby> = {}): Lobby => ({
  code: 'ABC347',
  phase: 'playing',
  difficulty: 'steady',
  host: 0,
  players: [{ seat: 0, name: 'Ada', role: 'whistler', connected: true }],
  ...patch,
});

import type { ActionOption } from '../protocol/ActionOption';
import type { Explorer } from '../protocol/Explorer';
import type { GameView } from '../protocol/GameView';
import type { Lobby } from '../protocol/Lobby';
import type { Tile } from '../protocol/Tile';

export const tile = (patch: Partial<Tile> = {}): Tile => ({
  pos: { x: 0, y: 0 },
  feature: 'lift',
  openings: 0b1111,
  blasted: 0,
  slope: null,
  breaks: null,
  flooded: false,
  rubble: false,
  roped: false,
  ...patch,
});

export const explorer = (patch: Partial<Explorer> = {}): Explorer => ({
  seat: 0,
  player: 0,
  name: 'Ada',
  role: 'bodyguard',
  pos: { x: 0, y: 0 },
  side: null,
  breath: 3,
  maxBreath: 3,
  status: 'standing',
  hidden: false,
  hiding: 0,
  ...patch,
});

/** An action that can be played for nothing, unless `patch` says otherwise. */
export const option = (
  action: ActionOption['action'],
  patch: Partial<ActionOption> = {},
): ActionOption => ({ action, cost: 0, blocked: null, risk: null, check: null, ...patch });

export const view = (patch: Partial<GameView> = {}): GameView => ({
  tiles: [tile()],
  roomsLeft: 65,
  rooms: 65,
  skylightAmongLast: 6,
  kept: null,
  explorers: [explorer()],
  prowlers: [],
  turn: {
    round: 1,
    first: 0,
    seat: 0,
    actions: 2,
    exerted: false,
    hid: false,
    ordered: null,
    led: false,
  },
  pending: null,
  card: null,
  cardsLeft: 20,
  spores: false,
  charges: 0,
  redraws: 0,
  exits: [],
  outcome: null,
  options: [option({ type: 'endTurn' })],
  threats: [],
  advice: null,
  ...patch,
});

export const lobby = (patch: Partial<Lobby> = {}): Lobby => ({
  code: 'ABC347',
  phase: 'playing',
  difficulty: 'steady',
  host: 0,
  players: [{ seat: 0, name: 'Ada', roles: ['bodyguard'], connected: true }],
  rolesEach: { min: 1, max: 1 },
  ...patch,
});

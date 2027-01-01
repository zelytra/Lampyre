import type { Echo } from '../../protocol/Echo';
import type { Role } from '../../protocol/Role';
import type { MARK } from '../../scene/palette';
import type { Print } from '../../scene/survey';
import type { IconName } from '../icons';
import type { Move, Pose } from './stage';

/** What a sign says of its icon: it is lost, won, kept, or of no use. */
export type Tone = 'plain' | 'bad' | 'good' | 'kept' | 'none';

export type Look =
  | { pawn: Role }
  | { prowler: true }
  | { room: Print }
  | { slip: 'rope' | 'breach' }
  | { token: 'flood' | 'rubble' | 'gas' }
  | { sign: IconName; tone: Tone; count?: number }
  | { trade: Role }
  | { die: number }
  | { frame: keyof typeof MARK }
  | { card: Echo; twice?: boolean }
  | { medal: 'gold' | 'silver' | 'bronze' | 'lost' }
  | { cursor: true }
  | {
      mark:
        | 'place'
        | 'pile'
        | 'ring'
        | 'blast'
        | 'deck'
        | 'back'
        | 'active'
        | 'cover'
        | 'gloom'
        | 'note'
        | 'advice';
    };

export interface Actor {
  look: Look;
  from?: Partial<Pose>;
  moves?: Move[];
}

export interface Scene {
  /** The rooms on the table, and how many of them the picture is wide. */
  rooms: { x: number; y?: number; print: Print }[];
  wide?: number;
  /** Who and what moves. Of two flat pieces in the same place, the last one is on top. */
  actors: Actor[];
  /** Who looks may go round the table, in degrees, or come closer. */
  view?: { at: number; for: number; turn?: number; zoom?: number }[];
  /** In milliseconds: when it starts again, and the moment that tells it best, standing still. */
  last: number;
  still: number;
}

export const [EAST, SOUTH, WEST, NORTH] = [1, 2, 4, 8];
export const WAY = EAST | WEST;

export const room = (
  x: number,
  feature: Print['feature'],
  openings: number,
  more?: Partial<Print>,
) => ({
  x,
  print: { feature, openings, slope: null, breaks: null, ...more },
});
export const gallery = (x: number, openings: number) => room(x, 'gallery', openings);

export const HOP = 420;
export const hop = (at: number, x: number, to: Partial<Pose> = {}): Move => ({
  at,
  for: HOP,
  to: { x, ...to },
  arc: 0.28,
});
/** A pawn falls on its side, or gets back on its feet. */
export const fall = (at: number, turn = -84): Move => ({ at, for: 260, to: { turn } });
export const rise = (at: number): Move => ({ at, for: 300, to: { turn: 0 }, arc: 0.12 });

export const pawn = (
  role: Role,
  x: number,
  moves: Move[] = [],
  from: Partial<Pose> = {},
): Actor => ({
  look: { pawn: role },
  from: { x, y: 0.18, ...from },
  moves,
});

/** Something that is only there for a while, over a room. */
export const over = (look: Look, x: number, at: number, until: number, z = 0.92): Actor => ({
  look,
  from: { x, y: 0, z: z - 0.12, size: 0.4, show: 0 },
  moves: [
    { at, for: 180, to: { z, size: 1, show: 1 } },
    { at: until, for: 180, to: { show: 0 } },
  ],
});
export const sign = (
  icon: IconName,
  tone: Tone,
  x: number,
  at: number,
  until: number,
  count?: number,
): Actor => over({ sign: icon, tone, count }, x, at, until);

/** A token is laid on a room from above. */
export const laid = (token: 'flood' | 'rubble' | 'gas', x: number, at: number): Actor => ({
  look: { token },
  from: { x, z: 1.1, show: 0, up: 0 },
  moves: [
    { at, for: 90, to: { z: 0.95, show: 1 } },
    { at: at + 90, for: 260, to: { z: 0.03 } },
  ],
});
/** The same, there from the start. */
export const lying = (token: 'flood' | 'rubble', x: number, moves: Move[] = []): Actor => ({
  look: { token },
  from: { x, z: 0.03, up: 0 },
  moves,
});

export const slip = (kind: 'rope' | 'breach', x: number, at: number): Actor => ({
  look: { slip: kind },
  from: { x, z: 0.7, show: 0, up: 0 },
  moves: [
    { at, for: 90, to: { z: 0.6, show: 1 } },
    { at: at + 90, for: 240, to: { z: 0.02 } },
  ],
});

/** The faces a die shows as it rolls, one after the other. It stops on the last one. */
export const roll = (x: number, at: number, until: number, faces: number[]): Actor[] =>
  faces.map((die, index) => {
    const start = at + index * 130;
    const end = index === faces.length - 1 ? until : start + 130;
    const turn = (faces.length - 1 - index) * 50;
    return {
      look: { die },
      from: { x, z: 0.95, turn, show: 0 },
      moves: [
        { at: start, for: 0, to: { show: 1 } },
        { at: end, for: 0, to: { show: 0 } },
      ],
    };
  });

export const ring = (x: number, at: number): Actor => ({
  look: { mark: 'ring' },
  from: { x, y: 0.1, z: 0.02, size: 0.3, show: 0, up: 0 },
  moves: [
    { at, for: 0, to: { show: 1 } },
    { at, for: 600, to: { size: 1.25, show: 0 } },
  ],
});

/** A tile in hand, shown to whoever looks before it is laid. */
export const HELD = { z: 0.55, size: 0.72, up: 0.75 };
export const ON_PILE = { x: 1, y: 0, z: 0.14, size: 0.8, up: 0 };
export const pile: Actor = { look: { mark: 'pile' }, from: { x: 1, up: 0, size: 0.8 } };
export const place: Actor = { look: { mark: 'place' }, from: { z: 0.01, up: 0 } };

/** The same, on another row of the table: all that was said of a row at 0 is moved with it. */
export const onRow = (y: number, ...actors: Actor[]): Actor[] =>
  actors.map(({ look, from = {}, moves = [] }) => ({
    look,
    from: { ...from, y: (from.y ?? 0) + y },
    moves: moves.map((move) =>
      move.to.y === undefined ? move : { ...move, to: { ...move.to, y: move.to.y + y } },
    ),
  }));
export const roomsOnRow = (y: number, ...rooms: Scene['rooms']): Scene['rooms'] =>
  rooms.map((each) => ({ ...each, y }));

/** From room to room in one go. */
export const walk = (at: number, xs: number[], pace = 330): Move[] =>
  xs.map((x, index) => ({ at: at + index * pace, for: pace, to: { x }, arc: 0.2 }));

/** A room laid on the table from above. */
export const found = (
  x: number,
  at: number,
  feature: Print['feature'],
  openings: number,
): Actor => ({
  look: { room: { feature, openings, slope: null, breaks: null } },
  from: { x, z: 1, show: 0, up: 0 },
  moves: [
    { at, for: 120, to: { z: 0.85, show: 1 } },
    { at: at + 120, for: 300, to: { z: 0.01 } },
  ],
});

/** A card of the pit: it is drawn, turned over in front of everybody, then left by the deck. */
export const card = (
  echo: Echo,
  at: number,
  until: number,
  deck: { x: number; y: number },
  shown: { x: number; y: number },
  more: { twice?: boolean; size?: number } = {},
): Actor[] => {
  const held = { ...shown, z: 1.15, up: 1, size: more.size ?? 1.7 };
  return [
    {
      look: { mark: 'back' },
      from: { ...deck, z: 0.16, up: 0, show: 0 },
      moves: [
        { at, for: 0, to: { show: 1 } },
        { at, for: 420, to: held, arc: 0.2 },
        { at: at + 420, for: 150, to: { face: 0 } },
        { at: at + 570, for: 0, to: { show: 0 } },
      ],
    },
    {
      look: { card: echo, twice: more.twice },
      from: { ...held, face: 0, show: 0 },
      moves: [
        { at: at + 570, for: 0, to: { show: 1 } },
        { at: at + 570, for: 170, to: { face: 1 } },
        { at: until, for: 380, to: { ...deck, z: 0.18, up: 0, size: 1 }, arc: 0.1 },
      ],
    },
  ];
};
export const deckAt = (x: number, y: number): Actor => ({
  look: { mark: 'deck' },
  from: { x, y, z: 0.1, up: 0 },
});

/** Somebody tries, and comes back: there is no way through. */
export const stopped = (at: number, from: number, to: number): Move[] => [
  { at, for: 260, to: { x: to }, arc: 0.14 },
  { at: at + 260, for: 320, to: { x: from } },
];

/** Where the mouse is: over what lies on the table, its tip on the point that is given. */
export const pointing = (x: number, y: number): Partial<Pose> => ({ x, y: y + 0.44, z: 0.4 });
/** It presses what it is on. */
export const press = (at: number): Move[] => [
  { at, for: 110, to: { size: 0.78 } },
  { at: at + 110, for: 130, to: { size: 1 } },
];

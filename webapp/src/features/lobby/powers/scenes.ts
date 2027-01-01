import type { Role } from '../../../protocol/Role';
import type { Print } from '../../../scene/survey';
import type { IconName } from '../../../shared/icons';
import type { Move, Pose } from './stage';

/** What a sign says of its icon: it is lost, won, kept, or of no use. */
export type Tone = 'plain' | 'bad' | 'good' | 'kept' | 'none';

export type Look =
  | { pawn: Role }
  | { prowler: true }
  | { room: Print }
  | { slip: 'rope' | 'breach' }
  | { token: 'flood' | 'rubble' }
  | { sign: IconName; tone: Tone; count?: number }
  | { trade: Role }
  | { die: number }
  | { mark: 'place' | 'pile' | 'ring' | 'blast' };

export interface Actor {
  look: Look;
  from?: Partial<Pose>;
  moves?: Move[];
}

export interface Scene {
  /** The rooms on the table, in one row, and how many of them the picture is wide. */
  rooms: { x: number; print: Print }[];
  wide?: number;
  /** Who and what moves. Of two flat pieces in the same place, the last one is on top. */
  actors: Actor[];
  /** In milliseconds: when it starts again, and the moment that tells it best, standing still. */
  last: number;
  still: number;
}

const [EAST, SOUTH, WEST, NORTH] = [1, 2, 4, 8];
const WAY = EAST | WEST;

const room = (x: number, feature: Print['feature'], openings: number, more?: Partial<Print>) => ({
  x,
  print: { feature, openings, slope: null, breaks: null, ...more },
});
const gallery = (x: number, openings: number) => room(x, 'gallery', openings);

const HOP = 420;
const hop = (at: number, x: number, to: Partial<Pose> = {}): Move => ({
  at,
  for: HOP,
  to: { x, ...to },
  arc: 0.28,
});
/** A pawn falls on its side, or gets back on its feet. */
const fall = (at: number, turn = -84): Move => ({ at, for: 260, to: { turn } });
const rise = (at: number): Move => ({ at, for: 300, to: { turn: 0 }, arc: 0.12 });

const pawn = (role: Role, x: number, moves: Move[] = [], from: Partial<Pose> = {}): Actor => ({
  look: { pawn: role },
  from: { x, y: 0.18, ...from },
  moves,
});

/** Something that is only there for a while, over a room. */
const over = (look: Look, x: number, at: number, until: number, z = 0.92): Actor => ({
  look,
  from: { x, y: 0, z: z - 0.12, size: 0.4, show: 0 },
  moves: [
    { at, for: 180, to: { z, size: 1, show: 1 } },
    { at: until, for: 180, to: { show: 0 } },
  ],
});
const sign = (
  icon: IconName,
  tone: Tone,
  x: number,
  at: number,
  until: number,
  count?: number,
): Actor => over({ sign: icon, tone, count }, x, at, until);

/** A token is laid on a room from above. */
const laid = (token: 'flood' | 'rubble', x: number, at: number): Actor => ({
  look: { token },
  from: { x, z: 1.1, show: 0, up: 0 },
  moves: [
    { at, for: 90, to: { z: 0.95, show: 1 } },
    { at: at + 90, for: 260, to: { z: 0.03 } },
  ],
});
/** The same, there from the start. */
const lying = (token: 'flood' | 'rubble', x: number, moves: Move[] = []): Actor => ({
  look: { token },
  from: { x, z: 0.03, up: 0 },
  moves,
});

const slip = (kind: 'rope' | 'breach', x: number, at: number): Actor => ({
  look: { slip: kind },
  from: { x, z: 0.7, show: 0, up: 0 },
  moves: [
    { at, for: 90, to: { z: 0.6, show: 1 } },
    { at: at + 90, for: 240, to: { z: 0.02 } },
  ],
});

/** The faces a die shows as it rolls, one after the other. It stops on the last one. */
const roll = (x: number, at: number, until: number, faces: number[]): Actor[] =>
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

const ring = (x: number, at: number): Actor => ({
  look: { mark: 'ring' },
  from: { x, y: 0.1, z: 0.02, size: 0.3, show: 0, up: 0 },
  moves: [
    { at, for: 0, to: { show: 1 } },
    { at, for: 600, to: { size: 1.25, show: 0 } },
  ],
});

/** A tile in hand, shown to whoever looks before it is laid. */
const HELD = { z: 0.55, size: 0.72, up: 0.75 };
const ON_PILE = { x: 1, y: 0, z: 0.14, size: 0.8, up: 0 };
const pile: Actor = { look: { mark: 'pile' }, from: { x: 1, up: 0, size: 0.8 } };
const place: Actor = { look: { mark: 'place' }, from: { z: 0.01, up: 0 } };

export const SCENES: Record<Role, Record<'first' | 'second', Scene>> = {
  diver: {
    // Into a basin, and out of another one on the next turn.
    first: {
      rooms: [room(-1, 'basin', EAST), gallery(0, WAY), room(1, 'basin', WEST)],
      actors: [
        ring(-1, 1000),
        ring(1, 2750),
        pawn('diver', -1, [
          { at: 600, for: 360, to: { z: 0 }, arc: 0.45 },
          { at: 960, for: 260, to: { z: -0.75 } },
          { at: 1220, for: 0, to: { x: 1, show: 0 } },
          { at: 2700, for: 0, to: { show: 1 } },
          { at: 2700, for: 380, to: { z: 0 }, arc: 0.3 },
        ]),
        sign('round', 'plain', 0, 1500, 2500),
      ],
      last: 4300,
      still: 3300,
    },
    // A basin is flooded: the diver walks in, and loses nothing.
    second: {
      rooms: [gallery(-1, EAST), room(0, 'basin', WAY), gallery(1, WEST)],
      actors: [
        laid('flood', 0, 500),
        ring(0, 1650),
        pawn('diver', -1, [hop(1250, 0, { z: -0.16 }), hop(3200, 1, { z: 0 })]),
        sign('life', 'kept', 0, 1900, 2950),
      ],
      last: 4400,
      still: 2400,
    },
  },
  scout: {
    // The room drawn goes back to the pile, and the next one is laid.
    first: {
      rooms: [gallery(-1, EAST)],
      actors: [
        place,
        pile,
        {
          look: { room: { feature: 'den', openings: WAY, slope: null, breaks: null } },
          from: { ...ON_PILE, show: 0 },
          moves: [
            { at: 500, for: 0, to: { show: 1 } },
            { at: 500, for: 480, to: { x: 0, ...HELD }, arc: 0.2 },
            { at: 2000, for: 480, to: ON_PILE, arc: 0.2 },
            { at: 2480, for: 0, to: { show: 0 } },
          ],
        },
        {
          look: { room: { feature: 'gallery', openings: WAY, slope: null, breaks: null } },
          from: { ...ON_PILE, show: 0 },
          moves: [
            { at: 2650, for: 0, to: { show: 1 } },
            { at: 2650, for: 480, to: { x: 0, ...HELD }, arc: 0.2 },
            { at: 3500, for: 320, to: { z: 0.01, size: 1, up: 0 } },
          ],
        },
        pawn('scout', -1),
        over({ sign: 'redraw', tone: 'plain' }, 0, 1300, 2000, 1.1),
      ],
      last: 4900,
      still: 1700,
    },
    // A prowler goes past the scout as if nobody were there, and takes the next one.
    second: {
      rooms: [gallery(-1, EAST), gallery(0, WAY), room(1, 'den', WEST)],
      actors: [
        pawn('medic', -1, [fall(2850, 84)]),
        {
          look: { prowler: true },
          from: { x: 1, y: -0.05 },
          moves: [hop(700, 0), hop(2350, -1)],
        },
        pawn('scout', 0, [], { y: 0.3 }),
        sign('life', 'kept', 0, 1250, 2250),
        sign('life', 'bad', -1, 2950, 3900, 3),
      ],
      last: 4600,
      still: 1700,
    },
  },
  geologist: {
    // There is a wall between the two rooms, and the stones go all the same.
    first: {
      rooms: [gallery(-0.5, WEST | NORTH), gallery(0.5, EAST | SOUTH)],
      wide: 2.6,
      actors: [
        lying('rubble', 0.5, [
          { at: 1500, for: 160, to: { size: 1.08 } },
          { at: 1660, for: 420, to: { z: 0.9, y: -0.5, turn: 50, show: 0 } },
        ]),
        pawn('geologist', -0.5),
        {
          look: { trade: 'geologist' },
          from: { x: 0, y: 0.1, z: 0.6, size: 0.4, show: 0 },
          moves: [
            { at: 500, for: 180, to: { size: 1, show: 1 } },
            { at: 700, for: 200, to: { turn: -35 } },
            { at: 900, for: 120, to: { turn: 30 } },
            { at: 1080, for: 200, to: { turn: -35 } },
            { at: 1280, for: 120, to: { turn: 30 } },
            { at: 1900, for: 180, to: { show: 0 } },
          ],
        },
      ],
      last: 3500,
      still: 1000,
    },
    // Of the room drawn and the one in reserve, one is laid and the other is kept.
    second: {
      rooms: [gallery(-1, EAST)],
      actors: [
        place,
        pile,
        {
          look: { room: { feature: 'basin', openings: WAY, slope: null, breaks: null } },
          from: { x: -0.36, ...HELD, z: 0.95, size: 0.55 },
          moves: [{ at: 2200, for: 480, to: { x: 0, z: 0.01, size: 1, up: 0 } }],
        },
        {
          look: { room: { feature: 'den', openings: WAY, slope: null, breaks: null } },
          from: { ...ON_PILE, show: 0 },
          moves: [
            { at: 600, for: 0, to: { show: 1 } },
            { at: 600, for: 480, to: { x: 0.3, ...HELD, z: 0.95, size: 0.55 }, arc: 0.1 },
            { at: 2800, for: 360, to: { x: -0.36 } },
          ],
        },
        pawn('geologist', -1),
      ],
      last: 4400,
      still: 1700,
    },
  },
  engineer: {
    // A hole through the wall for good, then a die for the faults: one of them comes down.
    first: {
      rooms: [
        gallery(-1, WEST | NORTH),
        gallery(0, EAST),
        room(1, 'fault', WEST, { breaks: [2, 5] }),
      ],
      actors: [
        slip('breach', -0.5, 1300),
        laid('rubble', 1, 2900),
        pawn('engineer', -1),
        {
          look: { sign: 'charge', tone: 'plain' },
          from: { x: -1, y: 0.1, z: 0.9, size: 0.4, show: 0 },
          moves: [
            { at: 400, for: 180, to: { size: 1, show: 1 } },
            { at: 600, for: 420, to: { x: -0.5, z: 0.3, size: 0.8 }, arc: 0.15 },
            { at: 1180, for: 60, to: { show: 0 } },
          ],
        },
        {
          look: { mark: 'blast' },
          from: { x: -0.5, y: 0.1, z: 0.3, size: 0.2, show: 0 },
          moves: [
            { at: 1180, for: 120, to: { size: 1.2, show: 1 } },
            { at: 1300, for: 340, to: { size: 1.6, show: 0 } },
          ],
        },
        ...roll(1, 1900, 2850, [6, 3, 1, 4, 5]),
      ],
      last: 4500,
      still: 2700,
    },
    // Two of them under the same stones: three lives for one, a single one for the engineer.
    second: {
      rooms: [gallery(-1, EAST), room(0, 'fault', WAY, { breaks: [2, 5] }), gallery(1, WEST)],
      actors: [
        laid('rubble', 0, 700),
        pawn('medic', -0.27, [fall(1050)], { y: 0.34 }),
        pawn(
          'engineer',
          0.27,
          [
            { at: 1050, for: 90, to: { turn: 9 } },
            { at: 1140, for: 160, to: { turn: 0 } },
          ],
          { y: 0.34 },
        ),
        sign('life', 'bad', -0.36, 1350, 3100, 3),
        sign('life', 'bad', 0.36, 1350, 3100, 1),
      ],
      last: 3900,
      still: 2200,
    },
  },
  climber: {
    // No die: the rope is there at once, and one goes up.
    first: {
      rooms: [room(-0.5, 'ledge', WAY, { slope: 0 }), gallery(0.5, WEST)],
      wide: 2.6,
      actors: [
        slip('rope', 0, 1500),
        pawn('climber', -0.72, [{ at: 2200, for: 700, to: { x: 0.5 }, arc: 0.45 }]),
        sign('die', 'none', -0.5, 500, 1450),
      ],
      last: 3900,
      still: 1900,
    },
    // Through a crevice, then over stones: one action each, as in any room.
    second: {
      rooms: [gallery(-1, EAST), room(0, 'squeeze', WAY), gallery(1, WEST)],
      actors: [
        lying('rubble', 1),
        pawn('climber', -1, [hop(700, 0), hop(1900, 1, { z: 0.16 })]),
        sign('action', 'plain', 0, 1050, 1750, 1),
        sign('action', 'plain', 1, 2250, 3000, 1),
      ],
      last: 3800,
      still: 2600,
    },
  },
  medic: {
    // A life back, and the other one is on their feet.
    first: {
      rooms: [gallery(-0.5, EAST), gallery(0.5, WEST)],
      wide: 2.6,
      actors: [
        pawn('engineer', 0.45, [{ ...rise(1850), to: { turn: 0, x: 0.76 } }], { y: 0, turn: 84 }),
        pawn('medic', -0.5, [hop(600, 0.22, { y: 0.3 })]),
        sign('life', 'good', 0.5, 1200, 2700, 1),
      ],
      last: 3600,
      still: 2400,
    },
    // For the same action, one goes through a room and the medic through two.
    second: {
      rooms: [gallery(-1, EAST), gallery(0, WAY), gallery(1, WEST)],
      actors: [
        pawn('scout', -1, [hop(700, 0, { x: -0.12 })], { x: -1.2, y: -0.12 }),
        pawn(
          'medic',
          -0.82,
          [
            { at: 1700, for: 300, to: { x: 0.1 }, arc: 0.2 },
            { at: 2000, for: 300, to: { x: 1 }, arc: 0.2 },
          ],
          { y: 0.26 },
        ),
        sign('action', 'plain', -0.12, 950, 1600, 1),
        sign('action', 'plain', 1, 2200, 3200, 1),
      ],
      last: 3900,
      still: 2700,
    },
  },
  bodyguard: {
    // Through the wall: the prowler leaves the board.
    first: {
      rooms: [gallery(-0.5, WEST | NORTH), room(0.5, 'den', EAST | SOUTH)],
      wide: 2.6,
      actors: [
        {
          look: { prowler: true },
          from: { x: 0.5, y: 0.05 },
          moves: [
            { at: 1150, for: 140, to: { x: 0.58, turn: 12 } },
            { at: 1290, for: 480, to: { x: 1.5, turn: 30, show: 0 }, arc: 0.35 },
          ],
        },
        pawn('bodyguard', -0.5, [
          { at: 800, for: 320, to: { x: -0.2 }, arc: 0.2 },
          { at: 1500, for: 380, to: { x: -0.5 } },
        ]),
        {
          look: { trade: 'bodyguard' },
          from: { x: -0.3, z: 0.75, size: 0.4, show: 0 },
          moves: [
            { at: 500, for: 180, to: { size: 1, show: 1 } },
            { at: 820, for: 300, to: { x: 0.1 } },
            { at: 1700, for: 200, to: { show: 0 } },
          ],
        },
      ],
      last: 3200,
      still: 900,
    },
    // The flood is for the bodyguard alone.
    second: {
      rooms: [gallery(-1, EAST), room(0, 'basin', WAY), gallery(1, WEST)],
      actors: [
        laid('flood', 0, 900),
        ring(0, 1250),
        pawn('medic', -0.3, [], { y: 0.3 }),
        pawn('bodyguard', 0.55, [{ at: 400, for: 360, to: { x: 0.22 }, arc: 0.12 }], { y: 0.34 }),
        sign('life', 'kept', -0.36, 1500, 3100),
        sign('life', 'bad', 0.36, 1500, 3100, 1),
      ],
      last: 3900,
      still: 2300,
    },
  },
  leader: {
    // A teammate plays at once, out of their turn.
    first: {
      rooms: [gallery(-1, EAST), gallery(0, WAY), gallery(1, WEST)],
      actors: [
        pawn('leader', -1),
        pawn('climber', 0, [hop(1600, 1)]),
        {
          look: { sign: 'order', tone: 'plain' },
          from: { x: -1, z: 0.9, size: 0.4, show: 0 },
          moves: [
            { at: 500, for: 200, to: { size: 1, show: 1 } },
            { at: 850, for: 450, to: { x: 0 }, arc: 0.15 },
            { at: 1500, for: 180, to: { show: 0 } },
          ],
        },
        sign('action', 'plain', 1, 1950, 2800, 1),
      ],
      last: 3600,
      still: 1400,
    },
    // A three: anybody else would be hurt by these rocks.
    second: {
      rooms: [gallery(-1, EAST), room(0, 'rough', WAY), gallery(1, WEST)],
      actors: [
        pawn('leader', -1, [hop(600, 0), hop(3300, 1)]),
        ...roll(-0.28, 1150, 3100, [5, 2, 6, 1, 3]),
        sign('life', 'kept', 0.3, 1950, 3100),
      ],
      last: 4500,
      still: 2500,
    },
  },
};

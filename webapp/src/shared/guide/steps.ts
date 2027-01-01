import type guide from '../../i18n/locales/guide.fr.json';
import { ROLES } from '../roles';
import {
  type Actor,
  card,
  deckAt,
  EAST,
  fall,
  found,
  gallery,
  HELD,
  hop,
  laid,
  type Look,
  lying,
  NORTH,
  onRow,
  over,
  pawn,
  pointing,
  press,
  rise,
  roll,
  room,
  roomsOnRow,
  type Scene,
  sign,
  slip,
  SOUTH,
  stopped,
  walk,
  WAY,
  WEST,
} from '../stage/actors';
import type { Move, Pose } from '../stage/stage';

export const CHAPTERS = ['expedition', 'turn', 'prowlers', 'dangers', 'end'] as const;
export type Chapter = (typeof CHAPTERS)[number];

/**
 * A page of the tutorial. Its words are in `i18n/locales/guide.*.json`, one line for each beat: when
 * the picture comes to what the line says, in milliseconds.
 */
export interface Step {
  id: keyof (typeof guide)['steps'];
  chapter: Chapter;
  beats: number[];
  scene: Scene;
}

const ANY = EAST | SOUTH | WEST | NORTH;

const shown = (at: number, more: Partial<Pose> = {}): Move => ({
  at,
  for: 180,
  to: { show: 1, size: 1, ...more },
});
const gone = (at: number): Move => ({ at, for: 180, to: { show: 0 } });

/** A frame of the board around a room, there for a while. */
const frame = (
  kind: 'reach' | 'run' | 'explore' | 'danger',
  x: number,
  at: number,
  until: number,
) =>
  ({
    look: { frame: kind },
    from: { x, z: 0.03, size: 0.7, show: 0, up: 0 },
    moves: [shown(at), gone(until)],
  }) satisfies Actor;

const active = (x: number, moves: Move[]): Actor => ({
  look: { mark: 'active' },
  from: { x, y: 0.14, z: 0.02, up: 0 },
  moves,
});

const prowler = (x: number, moves: Move[], from: Partial<Pose> = {}): Actor => ({
  look: { prowler: true },
  from: { x, y: -0.03, ...from },
  moves,
});

/** The cover comes down on whoever hides. */
const cover = (x: number, at: number): Actor => ({
  look: { mark: 'cover' },
  from: { x, y: 0.2, z: 0.9, show: 0 },
  moves: [
    { at, for: 120, to: { show: 1 } },
    { at: at + 120, for: 300, to: { z: 0 } },
  ],
});

const PILE = { x: 0, y: -0.8 };
const pile: Actor = { look: { mark: 'pile' }, from: { ...PILE, up: 0, size: 0.8 } };
/** A room goes from the pile to the hand, and is shown over the place at `x`. */
const drawn = (
  feature: 'spores' | 'basin' | 'gallery',
  openings: number,
  at: number,
  x: number,
  moves: Move[],
): Actor => ({
  look: { room: { feature, openings, slope: null, breaks: null } },
  from: { ...PILE, z: 0.14, size: 0.8, up: 0, show: 0 },
  moves: [
    { at, for: 0, to: { show: 1 } },
    { at, for: 520, to: { x, y: 0.2, ...HELD }, arc: 0.2 },
    ...moves,
  ],
});
const layDown = (at: number): Move => ({
  at,
  for: 320,
  to: { y: 0.3, z: 0.01, size: 1, up: 0 },
});

const CROWD = [
  { x: -0.25, y: -0.1 },
  { x: 0.25, y: -0.12 },
  { x: -0.22, y: 0.3 },
  { x: 0.24, y: 0.32 },
];

/** From the lift to the way out. */
const PATH = [
  { x: -0.5, y: -0.4 },
  { x: -0.5, y: 0.6 },
  { x: 0.5, y: 0.6 },
  { x: 1.5, y: 0.6 },
];

const clock = (x: number, at: number, spent: number, tone: 'plain' | 'good' = 'plain'): Actor => ({
  look: { sign: 'action', tone },
  from: { x, y: -0.85, z: 0.5, size: 0.5, show: 0 },
  moves: [
    { at, for: 200, to: { size: 1.5, show: 1 } },
    { at: spent, for: 260, to: { size: 1.1, show: 0.22 } },
  ],
});

/** Four of them around a medal, and how many did not make it. */
const crew = (
  x: number,
  at: number,
  medal: 'gold' | 'silver' | 'bronze' | 'lost',
  lost: number,
) => [
  {
    look: { medal } satisfies Look,
    from: { x, y: 0, z: 0.55, size: 0.3, show: 0 },
    moves: [shown(at, { size: 1.4 })],
  },
  ...(['medic', 'climber', 'leader', 'diver'] as const).map((role, index) => {
    const down = index >= 4 - lost;
    return pawn(
      role,
      x - 0.36 + index * 0.24 - (down ? 0.1 : 0),
      [{ at, for: 200, to: { show: 1 } }],
      {
        y: 0.95,
        size: 0.44,
        show: 0,
        turn: down ? 84 : 0,
      },
    );
  }),
];

export const STEPS: Step[] = [
  {
    id: 'goal',
    chapter: 'expedition',
    beats: [0, 2600, 6200],
    scene: {
      rooms: roomsOnRow(-0.4, room(-1.5, 'lift', ANY)),
      wide: 4.5,
      actors: [
        ...onRow(
          -0.4,
          found(-0.5, 2800, 'gallery', WEST | SOUTH),
          sign('lift', 'none', -1.5, 500, 2300),
        ),
        ...onRow(
          0.6,
          found(-0.5, 3400, 'basin', EAST | NORTH),
          found(0.5, 4000, 'gallery', WAY),
          found(1.5, 4800, 'skylight', WEST),
          sign('exit', 'good', 1.5, 5300, 6300),
        ),
        ...(['diver', 'medic', 'climber', 'bodyguard'] as const).map((role, index) => {
          const { x, y } = CROWD[index];
          const at = 6500 + [2, 0, 3, 1][index] * 380;
          return pawn(
            role,
            x - 1.5,
            PATH.map((to, room) => ({
              at: at + room * 330,
              for: 330,
              to: { x: to.x + x, y: to.y + y },
              arc: 0.2,
            })),
            { y: y - 0.4 },
          );
        }),
      ],
      last: 10400,
      still: 9300,
    },
  },
  {
    // The three of them go from the row in front to the one behind, one after the other.
    id: 'round',
    chapter: 'expedition',
    beats: [0, 3700, 5600, 8900],
    scene: {
      rooms: [
        ...roomsOnRow(-0.45, gallery(-1.5, EAST | SOUTH), gallery(-0.5, WAY | SOUTH)),
        ...roomsOnRow(-0.45, gallery(0.5, WEST | SOUTH)),
        ...roomsOnRow(0.55, gallery(-1.5, EAST | NORTH), room(-0.5, 'basin', WAY | NORTH)),
        ...roomsOnRow(0.55, gallery(0.5, WAY | NORTH), room(1.5, 'den', WEST)),
      ],
      wide: 4.7,
      actors: [
        deckAt(1.6, -0.5),
        ...onRow(0.55, laid('flood', -0.5, 7100)),
        ...onRow(
          0.55,
          active(-1.5, [
            { at: 600, for: 420, to: { y: -0.86 } },
            { at: 1250, for: 300, to: { x: -0.5, y: 0.14 } },
            { at: 1700, for: 420, to: { y: -0.86 } },
            { at: 2350, for: 300, to: { x: 0.5, y: 0.14 } },
            { at: 2800, for: 420, to: { y: -0.86 } },
            gone(3400),
            { at: 3600, for: 0, to: { x: -0.5 } },
            shown(9100),
          ]),
          pawn('medic', -1.5, [hop(600, -1.5, { y: -0.82 })]),
          pawn('climber', -0.5, [hop(1700, -0.5, { y: -0.82 })]),
          pawn('leader', 0.5, [hop(2800, 0.5, { y: -0.82 })]),
          prowler(1.5, [hop(4100, 0.5)]),
        ),
        ...onRow(-0.45, sign('round', 'plain', -0.5, 9300, 10900)),
        ...card('flood', 5700, 8100, { x: 1.6, y: -0.5 }, { x: 0, y: 0.3 }),
      ],
      last: 11600,
      still: 6700,
    },
  },
  {
    id: 'crew',
    chapter: 'expedition',
    beats: [0, 4600],
    scene: {
      rooms: [],
      wide: 5,
      actors: [
        ...ROLES.flatMap((role, index) => {
          const x = (index % 4) - 1.5;
          const row = index < 4 ? -0.55 : 0.75;
          return onRow(
            row,
            pawn(role, x - 0.16),
            over({ trade: role }, x + 0.26, 400 + index * 380, 4300, 0.55),
          );
        }),
        ...onRow(0.75, {
          look: { mark: 'note' },
          from: { x: -0.35, y: 0.1, z: 0.72, size: 0.4, show: 0 },
          moves: [shown(6000), gone(8200)],
        }),
        {
          look: { cursor: true },
          from: { ...pointing(1.4, 1.3), show: 0 },
          moves: [
            { at: 4600, for: 150, to: { show: 1 } },
            { at: 4800, for: 700, to: pointing(-0.6, 0.7) },
            ...press(5650),
          ],
        },
      ],
      last: 9000,
      still: 4000,
    },
  },
  {
    id: 'turn',
    chapter: 'turn',
    beats: [0, 2600, 5900, 10600],
    scene: {
      rooms: roomsOnRow(
        0.35,
        gallery(-1.5, EAST),
        gallery(-0.5, WAY),
        gallery(0.5, WAY),
        gallery(1.5, WEST),
      ),
      wide: 4.7,
      actors: [
        clock(-0.7, 400, 2900),
        clock(0, 700, 4100),
        clock(0.7, 6100, 7000, 'good'),
        ...onRow(
          0.35,
          active(-1.5, [
            { at: 2900, for: 420, to: { x: -0.5 } },
            { at: 4100, for: 420, to: { x: 0.5 } },
            { at: 7000, for: 420, to: { x: 1.5 } },
          ]),
          pawn('leader', -1.5, [hop(2900, -0.5), hop(4100, 0.5), hop(7000, 1.5)]),
          ...roll(0.95, 7900, 9300, [5, 3, 6, 2]),
          sign('life', 'bad', 1.6, 8600, 10300, 1),
          // The button that shines is the one to press.
          {
            look: { mark: 'advice' },
            from: { x: -0.4, y: 0.2, z: 0.75, size: 0.4, show: 0 },
            moves: [shown(10900, { size: 1.15 }), gone(12900)],
          },
          {
            look: { cursor: true },
            from: { ...pointing(0.6, 0.45), show: 0 },
            moves: [
              { at: 11100, for: 150, to: { show: 1 } },
              { at: 11300, for: 600, to: { x: -0.25, y: 0.52, z: 0.75 } },
              ...press(12000),
            ],
          },
        ),
      ],
      last: 13600,
      still: 3600,
    },
  },
  {
    id: 'screen',
    chapter: 'turn',
    beats: [0, 3900, 6500, 9600],
    scene: {
      rooms: [
        ...roomsOnRow(-0.55, room(1.5, 'den', SOUTH)),
        ...roomsOnRow(0.45, gallery(-0.5, WAY), gallery(0.5, WAY), gallery(1.5, WEST | NORTH)),
      ],
      wide: 4.6,
      actors: onRow(
        0.45,
        frame('explore', -1.5, 1100, 2500),
        frame('reach', 0.5, 300, 2500),
        frame('run', 1.5, 700, 2500),
        frame('danger', 1.5, 4400, 6200),
        pawn('scout', -0.5, [hop(2600, 0.5)]),
        prowler(1.5, [shown(4000), gone(6200)], { y: -1.03, show: 0, size: 0.6 }),
        {
          look: { mark: 'note' },
          from: { x: 1.35, y: -1, z: 0.45, size: 0.4, show: 0 },
          moves: [shown(7400), gone(9300)],
        },
        {
          look: { cursor: true },
          from: pointing(1.1, 0.42),
          moves: [
            { at: 1400, for: 600, to: pointing(0.62, 0.15) },
            ...press(2150),
            { at: 2700, for: 500, to: pointing(0.9, 0.42) },
            { at: 6600, for: 500, to: pointing(1.5, -0.95) },
            { at: 9700, for: 300, to: { ...pointing(0.9, 0.42), size: 0.8 } },
            { at: 10100, for: 800, to: { x: -0.9 } },
            { at: 11000, for: 800, to: { x: 0.9 } },
            { at: 11900, for: 200, to: { size: 1 } },
          ],
        },
      ),
      view: [
        { at: 10100, for: 800, turn: -26 },
        { at: 11000, for: 800, turn: 0 },
        { at: 12100, for: 600, zoom: 1.25 },
        { at: 12900, for: 500, zoom: 1 },
      ],
      last: 13900,
      still: 1600,
    },
  },
  {
    id: 'discover',
    chapter: 'turn',
    beats: [0, 3000, 6400],
    scene: {
      rooms: roomsOnRow(0.3, gallery(0, WAY)),
      wide: 3.9,
      actors: [
        pile,
        ...onRow(0.3, frame('explore', -1, 300, 4500), frame('explore', 1, 300, 7900)),
        drawn('spores', EAST | SOUTH, 3200, -1, [layDown(4500)]),
        drawn('basin', WAY, 6600, 1, [layDown(7900)]),
        ...onRow(
          0.3,
          pawn('climber', 0, [hop(8400, 1)]),
          sign('look', 'plain', 0, 3400, 5900),
          sign('enter', 'plain', 1, 8900, 10300),
          {
            look: { cursor: true },
            from: pointing(0.5, 0.8),
            moves: [
              { at: 1100, for: 600, to: pointing(-0.9, 0.1) },
              ...press(1900),
              { at: 2400, for: 400, to: pointing(0.3, 0.8) },
              { at: 5400, for: 500, to: pointing(1.1, 0.1) },
              ...press(6050),
              { at: 6400, for: 400, to: pointing(0.3, 0.8) },
            ],
          },
        ),
      ],
      last: 11000,
      still: 5000,
    },
  },
  {
    // Two free exits. A dead end goes on one of them: another one would seal the pit.
    id: 'place',
    chapter: 'turn',
    beats: [0, 3000, 6400],
    scene: {
      rooms: roomsOnRow(0.3, gallery(0, WAY)),
      wide: 3.7,
      actors: [
        pile,
        ...onRow(0.3, frame('explore', -1, 300, 5100), frame('explore', 1, 300, 10200)),
        drawn('gallery', WEST, 500, 1, [
          { at: 1800, for: 520, to: { x: -1 }, arc: 0.1 },
          { at: 3300, for: 380, to: { turn: 90 } },
          { at: 4100, for: 380, to: { turn: 180 } },
          layDown(5000),
        ]),
        drawn('gallery', WEST, 6700, 1, [
          { at: 9300, for: 480, to: { ...PILE, z: 0.14, size: 0.8, up: 0 }, arc: 0.2 },
          { at: 9780, for: 0, to: { show: 0 } },
        ]),
        ...onRow(
          0.3,
          pawn('leader', 0),
          sign('round', 'plain', -1, 3300, 4700),
          sign('enter', 'none', 1, 7500, 9200),
        ),
      ],
      last: 10900,
      still: 4700,
    },
  },
  {
    id: 'move',
    chapter: 'turn',
    beats: [0, 2600, 5300],
    scene: {
      rooms: [
        ...roomsOnRow(-0.6, gallery(2, WEST | NORTH)),
        ...roomsOnRow(
          0.4,
          gallery(-2, EAST),
          gallery(-1, WAY),
          gallery(0, WAY),
          gallery(1, WAY),
          gallery(2, WEST | NORTH),
        ),
      ],
      wide: 5.3,
      actors: onRow(
        0.4,
        pawn('medic', -2, [
          hop(700, -1),
          ...walk(2900, [0, 1, 2]),
          { at: 5700, for: 280, to: { y: -0.24 }, arc: 0.1 },
          { at: 5980, for: 320, to: { y: 0.18 } },
          { at: 6700, for: 280, to: { y: -0.24 }, arc: 0.1 },
          { at: 6980, for: 320, to: { y: 0.18 } },
        ]),
        sign('action', 'plain', -1, 1150, 2400, 1),
        sign('action', 'plain', 2, 3950, 5100, 2),
        sign('run', 'none', 1.5, 5900, 7600),
      ),
      last: 8300,
      still: 4500,
    },
  },
  {
    id: 'passages',
    chapter: 'turn',
    beats: [0, 2800, 5500],
    scene: {
      rooms: [gallery(-1.5, EAST), room(-0.5, 'squeeze', WAY), room(0.5, 'basin', WAY)].concat(
        room(1.5, 'fault', WEST, { breaks: [2, 5] }),
      ),
      wide: 4.6,
      actors: [
        lying('flood', 0.5),
        lying('rubble', 1.5, [
          { at: 6300, for: 160, to: { size: 1.08 } },
          { at: 6460, for: 420, to: { z: 0.9, y: -0.5, turn: 50, show: 0 } },
        ]),
        pawn('leader', -1.5, [
          { at: 700, for: 800, to: { x: -0.5 } },
          hop(3200, 0.5, { z: -0.16 }),
          hop(7500, 1.5, { z: 0 }),
        ]),
        sign('action', 'plain', -0.5, 1400, 2700, 2),
        sign('action', 'plain', 0.5, 3650, 5000, 2),
        sign('action', 'plain', 1.5, 5900, 7200, 2),
      ],
      last: 8900,
      still: 4300,
    },
  },
  {
    id: 'ropes',
    chapter: 'turn',
    beats: [0, 2600, 6700],
    scene: {
      rooms: [
        room(-1.5, 'ledge', WAY, { slope: 0 }),
        gallery(-0.5, WAY),
        room(0.5, 'slide', WAY, { slope: 0 }),
        gallery(1.5, WEST),
      ],
      wide: 4.6,
      actors: [
        slip('rope', -1, 4300),
        pawn('engineer', -1.75, [
          ...stopped(600, -1.75, -1.35),
          ...stopped(1400, -1.75, -1.35),
          { at: 5100, for: 700, to: { x: -0.5 }, arc: 0.45 },
          { at: 7000, for: 320, to: { x: 0.18 }, arc: 0.15 },
          { at: 7320, for: 420, to: { x: 0.68, turn: -14 } },
          { at: 7740, for: 160, to: { turn: 0 } },
          ...stopped(8600, 0.68, 0.3),
        ]),
        sign('ledge', 'none', -1.35, 900, 2400),
        ...roll(-1.6, 2900, 4200, [1, 6, 3, 5]),
        sign('slide', 'none', 0.4, 8750, 10200),
      ],
      last: 10900,
      still: 3800,
    },
  },
  {
    id: 'dice',
    chapter: 'turn',
    beats: [0, 3900, 7000],
    scene: {
      rooms: roomsOnRow(0.35, gallery(-1, EAST), room(0, 'rough', WAY), gallery(1, WEST)),
      wide: 3.9,
      actors: [
        ...onRow(0.35, pawn('climber', -1, [hop(4300, 0)])),
        ...onRow(
          -0.35,
          ...roll(-0.5, 400, 3500, [2, 6, 1, 3, 5]),
          over({ sign: 'die', tone: 'kept' }, -0.5, 1100, 3500, 0.4),
          ...roll(0.5, 1600, 3500, [5, 1, 4, 2]),
          over({ sign: 'die', tone: 'none' }, 0.5, 2150, 3500, 0.4),
        ),
        ...onRow(
          0.35,
          ...roll(-0.42, 4800, 6700, [4, 6, 3]),
          sign('life', 'bad', 0.42, 5250, 6700, 1),
          ...(['rope', 'night', 'action', 'tremor'] as const).map((icon, index) => ({
            look: { sign: icon, tone: 'plain' } satisfies Look,
            from: { x: -1.05 + index * 0.7, y: -0.9, z: 0.5, size: 0.4, show: 0 },
            moves: [shown(7200 + index * 350, { size: 1.4 }), gone(9800)],
          })),
        ),
      ],
      last: 10500,
      still: 3000,
    },
  },
  {
    id: 'lives',
    chapter: 'turn',
    beats: [0, 3000, 6200],
    scene: {
      rooms: [gallery(-1, EAST), gallery(0, WAY), gallery(1, WEST)],
      wide: 3.5,
      actors: [
        pawn('climber', 0.2, [fall(1000, 84), { ...rise(4700), to: { turn: 0, x: 0.3 } }], {
          y: 0.02,
        }),
        pawn('engineer', -1, [hop(3300, -0.24, { y: 0.28 })]),
        sign('life', 'bad', 0.35, 1100, 2700, 3),
        sign('action', 'plain', -0.35, 3800, 5000, 2),
        sign('life', 'good', 0.4, 4500, 5900, 1),
        sign('life', 'good', -0.28, 6600, 8300, 1),
      ],
      last: 9000,
      still: 4600,
    },
  },
  {
    // Water and stones are nothing to it.
    id: 'prowlers',
    chapter: 'prowlers',
    beats: [0, 4200, 7900],
    scene: {
      rooms: roomsOnRow(
        0.3,
        gallery(-2, EAST),
        gallery(-1, WAY),
        room(0, 'fault', WAY, { breaks: [2, 5] }),
        room(1, 'basin', WAY),
        room(2, 'den', WEST),
      ),
      wide: 5.3,
      actors: [
        deckAt(-2, -0.85),
        ...onRow(
          0.3,
          lying('rubble', 0),
          lying('flood', 1),
          pawn('medic', -2, [fall(9050, 84)]),
          prowler(
            2,
            [shown(2900), hop(4700, 1), hop(5900, 0), hop(7100, -1), hop(8400, -1.9, { y: 0.02 })],
            { show: 0, size: 0.4 },
          ),
          sign('life', 'bad', -1.9, 9200, 10500, 3),
        ),
        ...card('prowl', 300, 2500, { x: -2, y: -0.85 }, { x: 0, y: 0.5 }),
      ],
      last: 11200,
      still: 7000,
    },
  },
  {
    id: 'escape',
    chapter: 'prowlers',
    beats: [0, 3200, 8200],
    scene: {
      rooms: [
        gallery(-2, EAST),
        gallery(-1, WAY),
        gallery(0, WAY),
        gallery(1, WAY),
        gallery(2, WEST),
      ],
      wide: 5.3,
      actors: [
        pawn('diver', -2),
        pawn('climber', 2),
        // Once one is hidden, it turns to the other.
        prowler(0, [hop(1700, -1), hop(6400, 0), hop(7300, 1), gone(9900)]),
        sign('prowler', 'plain', -2, 400, 2700, 1),
        sign('prowler', 'plain', 2, 400, 2700, 5),
        ...roll(-2, 3400, 4900, [3, 1, 6, 5]),
        cover(-2, 5000),
        ...roll(2, 8400, 9200, [2, 6, 4]),
        cover(2, 9250),
      ],
      last: 11000,
      still: 6200,
    },
  },
  {
    id: 'waters',
    chapter: 'dangers',
    beats: [0, 4200, 8600],
    scene: {
      rooms: roomsOnRow(
        0.35,
        room(-1.5, 'basin', EAST),
        gallery(-0.5, WAY),
        gallery(0.5, WAY),
        room(1.5, 'spores', WEST),
      ),
      wide: 4.7,
      actors: [
        deckAt(0, -0.85),
        ...onRow(
          0.35,
          laid('flood', -1.5, 2300),
          pawn('climber', -1.5, [{ at: 2650, for: 200, to: { z: -0.16 } }]),
          pawn('medic', 1.7, [], { y: 0.02 }),
          pawn('leader', 0.5, [hop(8900, 1.25, { y: 0.34 })]),
          {
            ...laid('gas', 1.5, 6500),
            moves: [
              { at: 6500, for: 300, to: { z: 0.5, show: 1 } },
              { at: 6800, for: 600, to: { z: 0.1, show: 0.85 } },
            ],
          },
          sign('life', 'bad', -1.5, 2800, 4000, 1),
          sign('life', 'bad', 1.55, 7200, 8500, 2),
          sign('life', 'bad', 1.2, 9400, 10900, 2),
        ),
        ...card('flood', 200, 1900, { x: 0, y: -0.85 }, { x: 0, y: 0.5 }),
        ...card('spores', 4300, 6100, { x: 0, y: -0.85 }, { x: 0, y: 0.5 }),
      ],
      last: 11600,
      still: 8000,
    },
  },
  {
    id: 'quakes',
    chapter: 'dangers',
    beats: [0, 5200, 10000],
    scene: {
      rooms: roomsOnRow(
        0.35,
        room(-1.5, 'fault', EAST, { breaks: [2, 5] }),
        gallery(-0.5, WAY),
        gallery(0.5, WAY),
        room(1.5, 'fault', WEST, { breaks: [1, 4] }),
      ),
      wide: 4.7,
      actors: [
        deckAt(0, -0.85),
        ...onRow(
          0.35,
          laid('rubble', -1.5, 3500),
          pawn('medic', -1.5, [fall(3850, 84)], { x: -1.65 }),
          pawn('climber', -0.5, [
            { at: 7100, for: 80, to: { turn: 7 } },
            { at: 7180, for: 160, to: { turn: -7 } },
            { at: 7340, for: 80, to: { turn: 0 } },
          ]),
          pawn('leader', 1.5, [
            { at: 7100, for: 80, to: { turn: -7 } },
            { at: 7180, for: 160, to: { turn: 7 } },
            { at: 7340, for: 80, to: { turn: 0 } },
          ]),
          ...roll(0.5, 2300, 4700, [3, 6, 1, 4, 5]),
          sign('life', 'bad', -1.5, 4000, 5000, 3),
          ...roll(-0.82, 7500, 9700, [4, 1, 6, 2]),
          sign('life', 'bad', -0.2, 8200, 9700, 1),
          ...roll(1.1, 7500, 9700, [2, 5, 3, 4]),
          sign('life', 'kept', 1.68, 8200, 9700),
        ),
        ...card('caveIn', 200, 1900, { x: 0, y: -0.85 }, { x: 0, y: 0.5 }),
        ...card('tremor', 5300, 7000, { x: 0, y: -0.85 }, { x: 0, y: 0.5 }),
        ...card('tremor', 10000, 12500, { x: 0, y: -0.85 }, { x: 0, y: 0.5 }, { twice: true }),
      ],
      last: 13500,
      still: 4300,
    },
  },
  {
    id: 'dark',
    chapter: 'end',
    beats: [0, 3700, 7200],
    scene: {
      rooms: roomsOnRow(0.4, gallery(-1, EAST), gallery(0, WAY), room(1, 'skylight', WEST)),
      wide: 4.1,
      actors: [
        {
          ...deckAt(0, -0.75),
          from: { x: 0, y: -0.75, z: 0.1, up: 0, size: 1.3 },
          moves: [gone(3800)],
        },
        ...[500, 1400, 2300].map(
          (at) =>
            ({
              look: { mark: 'back' },
              from: { x: 0, y: -0.75, z: 0.16, up: 0, size: 1.3, show: 0 },
              moves: [
                { at, for: 0, to: { show: 1 } },
                { at, for: 560, to: { x: 1.3, turn: 40, show: 0 }, arc: 0.3 },
              ],
            }) satisfies Actor,
        ),
        ...onRow(
          -0.75,
          ...[3, 2, 1, 0].map((left, index) => ({
            look: { sign: 'cards', tone: 'plain', count: left } satisfies Look,
            from: { x: -1, y: 0, z: 0.4, size: 1.4, show: index ? 0 : 1 },
            moves: [
              ...(index ? [{ at: 500 + index * 900 - 900, for: 0, to: { show: 1 } }] : []),
              { at: index < 3 ? 500 + index * 900 : 3600, for: 0, to: { show: 0 } },
            ],
          })),
        ),
        ...onRow(
          0.4,
          pawn('leader', -1, [{ at: 9200, for: 700, to: { z: -0.6, show: 0 } }]),
          pawn('medic', 1),
        ),
        {
          look: { mark: 'gloom' },
          from: { x: 1, y: 0.95, z: 0.34, show: 0 },
          moves: [{ at: 6000, for: 700, to: { show: 1 } }],
        },
        ...onRow(0.4, ...roll(-1, 7400, 9600, [4, 6, 3, 2]), sign('exit', 'kept', 1, 7700, 10200)),
        ...card('dark', 3800, 5800, { x: 0, y: -0.75 }, { x: 0, y: 0.6 }),
      ],
      last: 11000,
      still: 8600,
    },
  },
  {
    id: 'ending',
    chapter: 'end',
    beats: [0, 3800],
    scene: {
      rooms: [],
      wide: 5.1,
      actors: [
        ...[gallery(-1, EAST), gallery(0, WAY), room(1, 'skylight', WEST)].map(({ x, print }) => ({
          look: { room: print },
          from: { x, up: 0 },
          moves: [gone(3500)],
        })),
        pawn('leader', -1, [fall(1700, 84), gone(3500)]),
        pawn('climber', 1.2, [gone(3500)], { y: 0 }),
        pawn('medic', 0, [hop(700, 0.8, { y: 0.24 }), gone(3500)]),
        sign('exit', 'kept', 1, 1300, 3300),
        ...crew(-1.65, 4000, 'gold', 0),
        ...crew(-0.55, 5100, 'silver', 1),
        ...crew(0.55, 6200, 'bronze', 2),
        ...crew(1.65, 7300, 'lost', 3),
      ],
      last: 10200,
      still: 9000,
    },
  },
];

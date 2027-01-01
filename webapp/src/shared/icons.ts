import type { Action } from '../protocol/Action';
import type { Echo } from '../protocol/Echo';
import type { Feature } from '../protocol/Feature';

/** Every sign of the game, drawn with one pen. A card bears the sign of the rooms it strikes. */
export const SHAPES = {
  life: 'M9.2 3.5h5.6v5.7h5.7v5.6h-5.7v5.7H9.2v-5.7H3.5V9.2h5.7z',
  action:
    'M12 6.5a7.5 7.5 0 1 0 0 15a7.5 7.5 0 0 0 0-15zM12 10v4.2l2.6 1.6M9.7 2.5h4.6M12 2.5v4M18.6 7.3l1.2-1.2',
  die: 'M5.5 3.5h13a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM8.5 8.5v.01M15.5 8.5v.01M12 12v.01M8.5 15.5v.01M15.5 15.5v.01',
  lift: 'M6 8.5h12V21H6zM12 2.5v6M6 15h12M10 8.5V21M14 8.5V21',
  gallery: 'M4 21v-9a8 8 0 0 1 16 0v9M2.5 21h19',
  water:
    'M2.5 7.5q2.4-2.6 4.75 0t4.75 0t4.75 0t4.75 0M2.5 13q2.4-2.6 4.75 0t4.75 0t4.75 0t4.75 0M2.5 18.5q2.4-2.6 4.75 0t4.75 0t4.75 0t4.75 0',
  spores:
    'M7 13.5a3.8 3.8 0 0 1 0-7.6a5.2 5.2 0 0 1 9.8 1.2a3.3 3.3 0 0 1 .5 6.4zM4 17.5q2-1.8 4 0t4 0t4 0t4 0M8 21.3q2-1.8 4 0t4 0',
  rubble:
    'M2.5 20.5l3-6 4 1 2.5 5zM12 20.5l2.5-7 4 1.5 3 5.5zM8.5 11l3-3.5 3 2.5-1.5 3-3.5.5zM6 3v3.5M12 2v2.5M18 3.5V8',
  prowler:
    'M12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7zM9.2 11L6 5.5 2.5 11M14.8 11L18 5.5l3.5 5.5M8.8 14.5L5 15l-1.5 6M15.2 14.5l3.8.5 1.5 6M12 12.8v.5',
  squeeze: 'M2.5 3.5h3.5l3 5v7l-3 5H2.5M21.5 3.5H18l-3 5v7l3 5h3.5M12 3.5v17M10 18.2l2 2.3 2-2.3',
  ledge: 'M2.5 20h10.5V5.5h8.5M7 16.5V5M4 8l3-3 3 3',
  slide: 'M2.5 7c8 0 8.5 12 19 12M9.5 4c4 .5 6.5 3.5 9 8M19.5 7.5l-1 4.8-4.6-1.3',
  rough: 'M2 20.5h20M3.5 20.5L6 11l2.5 9.5M8.5 20.5L12.5 2.5l4 18M16.5 20.5l2-7 2 7M11.3 12h2.6',
  exit: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7',
  tremor: 'M2 12.5h3.5l2-6 3 12 3-15 3 12.5 2-3.5H22',
  night: 'M19.5 14.5A8.3 8.3 0 1 1 9.5 4.5a6.8 6.8 0 0 0 10 10z',
  round: 'M20 11a8 8 0 0 0-14.5-3.5M4 13a8 8 0 0 0 14.5 3.5M5.5 3v4.5H10M18.5 21v-4.5H14',
  cards: 'M8 3h11.5v15H8zM4.5 6.5v14.5h11',
  charge: 'M6.5 10h9v11.5h-9zM6.5 14h9M6.5 17.5h9M11 10c0-4.5 2.5-5 5.5-5M19 3v.01M20.5 6v.01',
  enter: 'M4 21v-9a8 8 0 0 1 16 0v9M12 21V9.5M8.5 17.5L12 21l3.5-3.5',
  look: 'M2 12c5-7.5 15-7.5 20 0-5 7.5-15 7.5-20 0zM12 8.8a3.2 3.2 0 1 0 0 6.4a3.2 3.2 0 0 0 0-6.4z',
  run: 'M3 6l6 6-6 6M12 6l6 6-6 6M21 6v12',
  rope: 'M12 4c5 0 8 1.5 8 3.5S17 11 12 11 4 9.5 4 7.5 7 4 12 4zM4 7.5v4.5C4 14 7 15.5 12 15.5s8-1.5 8-3.5V7.5M4 12v4.5C4 18.5 7 20 12 20h9',
  order: 'M6 21.5V3M6 4h13l-3.5 4.5L19 13H6',
  redraw: 'M9 7.5h11V21H9zM13 3H6a3 3 0 0 0-3 3v7M.5 10.5L3 13l2.5-2.5',
} as const;

export type IconName = keyof typeof SHAPES;

export const FEATURE_ICON: Record<Feature, IconName> = {
  lift: 'lift',
  gallery: 'gallery',
  basin: 'water',
  spores: 'spores',
  fault: 'rubble',
  den: 'prowler',
  squeeze: 'squeeze',
  ledge: 'ledge',
  slide: 'slide',
  rough: 'rough',
  skylight: 'exit',
};

export const ECHO_ICON: Record<Echo, IconName> = {
  tremor: 'tremor',
  flood: 'water',
  spores: 'spores',
  caveIn: 'rubble',
  prowl: 'prowler',
  dark: 'night',
};

/** What is drawn on the card of an action. Going somewhere bears the sign of the room instead. */
export const ACTION_ICON: Partial<Record<Action['type'], IconName>> = {
  reveal: 'look',
  explore: 'enter',
  swim: 'water',
  dive: 'water',
  surface: 'water',
  squeeze: 'squeeze',
  run: 'run',
  sprint: 'run',
  heal: 'life',
  clear: 'rubble',
  rope: 'rope',
  hide: 'night',
  exert: 'action',
  blast: 'charge',
  repel: 'prowler',
  order: 'order',
};

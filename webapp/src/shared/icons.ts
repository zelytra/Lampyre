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
    'M3.5 13.5a8.5 7 0 0 1 17 0zM10 13.5V19a2 2 0 0 0 4 0v-5.5M5 5v.01M9.5 2.8v.01M15 3.2v.01M19.5 5.5v.01',
  rubble:
    'M2.5 20.5l3-6 4 1 2.5 5zM12 20.5l2.5-7 4 1.5 3 5.5zM8.5 11l3-3.5 3 2.5-1.5 3-3.5.5zM6 3v3.5M12 2v2.5M18 3.5V8',
  prowler:
    'M12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 0 0 0-7zM9.2 11L6 5.5 2.5 11M14.8 11L18 5.5l3.5 5.5M8.8 14.5L5 15l-1.5 6M15.2 14.5l3.8.5 1.5 6M12 12.8v.5',
  squeeze: 'M2.5 3.5h3.5l3 5v7l-3 5H2.5M21.5 3.5H18l-3 5v7l3 5h3.5M12 3.5v17M10 18.2l2 2.3 2-2.3',
  ledge: 'M2.5 6.5h8v12h11M16 3.5v10.5M13 11.2l3 3 3-3',
  slide: 'M2.5 7c8 0 8.5 12 19 12M9.5 4c4 .5 6.5 3.5 9 8M19.5 7.5l-1 4.8-4.6-1.3',
  rough: 'M2.5 19.5l3.5-7 3 3.5 3.5-10.5 3.8 8 2-3 3.2 9z',
  exit: 'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8zM12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7',
  tremor: 'M2 12.5h3.5l2-6 3 12 3-15 3 12.5 2-3.5H22',
  night: 'M19.5 14.5A8.3 8.3 0 1 1 9.5 4.5a6.8 6.8 0 0 0 10 10z',
  round: 'M20 11a8 8 0 0 0-14.5-3.5M4 13a8 8 0 0 0 14.5 3.5M5.5 3v4.5H10M18.5 21v-4.5H14',
  cards: 'M8 3h11.5v15H8zM4.5 6.5v14.5h11',
  charge: 'M6.5 10h9v11.5h-9zM6.5 14h9M6.5 17.5h9M11 10c0-4.5 2.5-5 5.5-5M19 3v.01M20.5 6v.01',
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

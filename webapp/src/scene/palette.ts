import type { Feature } from '../protocol/Feature';

export const FLOOR_COLOR: Record<Feature, string> = {
  lift: '#6b6257',
  gallery: '#56636c',
  basin: '#3f6470',
  fault: '#75584a',
  spores: '#5b5175',
  den: '#35343d',
  hearth: '#62574f',
  skylight: '#77806a',
};

export const GLOW = {
  flame: '#ffb347',
  reach: '#ffc766',
  explore: '#6fe3c4',
  run: '#efe3c8',
  daylight: '#d8efff',
  danger: '#ff5f57',
  water: '#2aa7b8',
  spores: '#b58cff',
  dust: '#b59c86',
  eye: '#ffe9d6',
  quartz: '#c9e89a',
} as const;

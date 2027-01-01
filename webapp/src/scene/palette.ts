/** The paints and the inks of the box. The menus have the same in `styles/tokens.css`. */
export const TABLE_TOP = '#0a1f2e';
export const GLOOM = '#040c13';

export const INK = {
  line: '#071722',
  rock: '#0e2738',
  deep: '#050f18',
  pebble: '#17394d',
  pale: '#e6f7fb',
  die: '#eef6f8',
  slip: '#0a1d2a',
  board: '#2c566d',
} as const;

export const PAINT = {
  water: '#1f6f9c',
  rock: '#6b8ca5',
  /** The pieces are lighter than the print they lie on. */
  flood: '#3aaee6',
  rings: '#8adcfc',
  gas: '#6fbf35',
  fume: '#a8e85f',
  rope: '#d3ad6c',
  blast: '#f0682f',
  prowler: '#1d1b1f',
  eyes: '#ff4a34',
  shade: '#071019',
  lift: '#b5813f',
  lamp: '#fff2c9',
} as const;

/** The frames laid on the board to say what can be done. */
export const MARK = {
  reach: '#f4b82e',
  run: '#f4fbfd',
  explore: '#58d0ff',
  danger: '#ff4a3d',
  repel: '#a985f0',
  water: '#4fc0f5',
  heal: '#5fe0a8',
  gas: '#a8e85f',
} as const;

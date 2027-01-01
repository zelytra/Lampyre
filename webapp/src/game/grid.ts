import type { Cell } from '../protocol/Cell';
import type { Tile } from '../protocol/Tile';

export const SIDES = [0, 1, 2, 3] as const;

/** East, south, west, north, as in `grid.rs`: adding one to a direction is a quarter turn. */
const STEPS = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

export const sameCell = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y;
export const cellKey = ({ x, y }: Cell) => `${x},${y}`;
export const opposite = (dir: number) => (dir + 2) % 4;
export const isOpen = (openings: number, dir: number) => (openings & (1 << dir)) !== 0;

export function neighbour({ x, y }: Cell, dir: number): Cell {
  const [dx, dy] = STEPS[dir % 4];
  return { x: x + dx, y: y + dy };
}

export const tileAt = (tiles: Tile[], pos: Cell) => tiles.find((tile) => sameCell(tile.pos, pos));

/** The side of `from` that touches `to`, or -1. */
export const sideTowards = (from: Cell, to: Cell) =>
  SIDES.findIndex((dir) => sameCell(neighbour(from, dir), to));

/** Where `to` lies, as the crow flies: so many steps to one side, then to another. */
export const wayTowards = (from: Cell, to: Cell) =>
  SIDES.flatMap((dir) => {
    const [dx, dy] = STEPS[dir];
    const steps = (to.x - from.x) * dx + (to.y - from.y) * dy;
    return steps > 0 ? [{ dir, steps }] : [];
  });

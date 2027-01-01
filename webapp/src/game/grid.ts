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

export function rotateOpenings(openings: number, turns: number): number {
  return SIDES.filter((dir) => isOpen(openings, dir)).reduce<number>(
    (bits, dir) => bits | (1 << ((dir + turns) % 4)),
    0,
  );
}

export const tileAt = (tiles: Tile[], pos: Cell) => tiles.find((tile) => sameCell(tile.pos, pos));

/** Rooms with an open passage to `pos`. */
export function connectedTiles(tiles: Tile[], pos: Cell): Tile[] {
  const from = tileAt(tiles, pos);
  if (!from) return [];
  return SIDES.filter((dir) => isOpen(from.openings, dir)).flatMap((dir) => {
    const next = tileAt(tiles, neighbour(pos, dir));
    return next && isOpen(next.openings, opposite(dir)) ? [next] : [];
  });
}

/** The places around the room at `pos` that it opens on, where nobody has been yet. */
export function freeExits(tiles: Tile[], pos: Cell): Cell[] {
  const from = tileAt(tiles, pos);
  if (!from) return [];
  return SIDES.filter((dir) => isOpen(from.openings, dir))
    .map((dir) => neighbour(pos, dir))
    .filter((beyond) => !tileAt(tiles, beyond));
}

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

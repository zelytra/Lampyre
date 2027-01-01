type Corner = readonly [x: number, y: number];

/** Half a little person, from the neck to between the legs: how far from the middle, how high. */
const HALF: readonly Corner[] = [
  [0, 0.54],
  [0.13, 0.54],
  [0.21, 0.48],
  [0.29, 0.37],
  [0.305, 0.275],
  [0.22, 0.27],
  [0.14, 0.36],
  [0.135, 0.22],
  [0.2, 0.1],
  [0.225, 0],
  [0.15, 0],
  [0.06, 0],
  [0.045, 0.12],
  [0, 0.17],
];

/** The corners of a body, all around it. They are bent: see `traceBody`. */
export const BODY: readonly Corner[] = [
  ...HALF,
  ...HALF.slice(1, -1)
    .map(([x, y]): Corner => [-x, y])
    .reverse(),
];

export const HEAD = { high: 0.645, radius: 0.15 } as const;
/** They all wear the same helmet, with a lamp on the front: the top of the head, over a brim. */
export const BRIM = { high: 0.67, radius: 0.195 } as const;
export const LAMP = { high: 0.735, radius: 0.04 } as const;

export const PAWN_HEIGHT = HEAD.high + HEAD.radius;
export const PAWN_WIDTH = 2 * Math.max(...HALF.map(([x]) => x));

interface Pen {
  moveTo: (x: number, y: number) => unknown;
  quadraticCurveTo: (cornerX: number, cornerY: number, x: number, y: number) => unknown;
}

/**
 * Draws a body through the middle of each edge, bent at each corner: nothing is sharp on a piece of
 * wood. The board cuts it in 3D, the menus draw it flat.
 */
export function traceBody(pen: Pen) {
  const middle = (index: number): Corner => {
    const [[x, y], [nextX, nextY]] = [BODY[index], BODY[(index + 1) % BODY.length]];
    return [(x + nextX) / 2, (y + nextY) / 2];
  };
  pen.moveTo(...middle(BODY.length - 1));
  BODY.forEach((corner, index) => pen.quadraticCurveTo(...corner, ...middle(index)));
}

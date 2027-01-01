/** Where a piece is on a little table, counted in tiles from its middle. */
export interface Pose {
  x: number;
  y: number;
  /** How high it is held. Under zero, it is in the water of a basin. */
  z: number;
  /** In degrees: a pawn is on the ground at a quarter of a turn. */
  turn: number;
  size: number;
  show: number;
  /** 1 shows its face, 0 only its edge: a card is turned over between the two. */
  face: number;
  /** 1 faces whoever looks, as a pawn on its foot. 0 lies flat on the table, as a tile. */
  up: number;
}

export interface Move {
  /** When it starts and how long it takes, in milliseconds. */
  at: number;
  for: number;
  to: Partial<Pose>;
  /** How high it is carried on the way. */
  arc?: number;
}

/** How far the table leans back, in degrees. */
export const LEAN = 48;

const REST: Pose = { x: 0, y: 0, z: 0, turn: 0, size: 1, show: 1, face: 1, up: 1 };
const STEPS = 8;

const tiles = (count: number) => `calc(var(--tile) * ${Number(count.toFixed(3))})`;
const soft = (part: number) => part * part * (3 - 2 * part);

export const poseOf = (pose: Partial<Pose>) => {
  const { x, y, z, turn, size, show, face, up } = { ...REST, ...pose };
  return {
    transform: `translate3d(${tiles(x)}, ${tiles(y)}, ${tiles(z)}) rotateX(${(-LEAN * up).toFixed(1)}deg) rotate(${turn.toFixed(1)}deg) scale(${(size * face).toFixed(3)}, ${size.toFixed(3)})`,
    opacity: show,
  };
};

/** The moves of a piece as the frames of an animation that takes `last` milliseconds. */
export function framesOf(from: Partial<Pose>, moves: readonly Move[], last: number): Keyframe[] {
  let pose: Pose = { ...REST, ...from };
  const frames: Keyframe[] = [{ offset: 0, ...poseOf(pose) }];
  for (const { at, for: during, to, arc = 0 } of moves) {
    const start = pose;
    const end = { ...pose, ...to };
    for (let step = 0; step <= STEPS; step += 1) {
      const part = step / STEPS;
      const way = soft(part);
      const now = { ...start };
      for (const key of Object.keys(REST) as (keyof Pose)[])
        now[key] = start[key] + (end[key] - start[key]) * way;
      now.z += arc * 4 * part * (1 - part);
      frames.push({ offset: (at + during * part) / last, ...poseOf(now) });
    }
    pose = end;
  }
  frames.push({ offset: 1, ...poseOf(pose) });
  return frames;
}

/** The table as it is seen, when who looks goes round it or comes closer. */
export function viewOf(
  moves: readonly { at: number; for: number; turn?: number; zoom?: number }[],
  last: number,
): Keyframe[] {
  const seen = (turn: number, zoom: number) => ({
    transform: `rotateY(${turn}deg) rotateX(${LEAN}deg) scale(${zoom})`,
    easing: 'ease-in-out',
  });
  let [turn, zoom] = [0, 1];
  const frames: Keyframe[] = [{ offset: 0, ...seen(turn, zoom) }];
  for (const move of moves) {
    frames.push({ offset: move.at / last, ...seen(turn, zoom) });
    ({ turn = turn, zoom = zoom } = move);
    frames.push({ offset: (move.at + move.for) / last, ...seen(turn, zoom) });
  }
  return [...frames, { offset: 1, ...seen(turn, zoom) }];
}

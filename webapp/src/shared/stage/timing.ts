import type { Scene } from './actors';

/** When the last move of a scene is over. */
export const overAt = ({ actors }: Scene) =>
  Math.max(...actors.flatMap(({ moves = [] }) => moves.map((move) => move.at + move.for)));

/** The moves that begin before the one before them is over: a piece is in one place at a time. */
export const overlaps = ({ actors }: Scene) =>
  actors.flatMap(({ look, moves = [] }) =>
    moves
      .slice(1)
      .filter((move, index) => move.at < moves[index].at + moves[index].for)
      .map((move) => ({ look, at: move.at })),
  );

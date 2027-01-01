import { ROLES } from '../roles';
import type { Actor } from '../stage/actors';
import { SCENES } from './scenes';

const all = ROLES.flatMap((role) =>
  (['first', 'second'] as const).map((power) => ({ role, power, scene: SCENES[role][power] })),
);
const isPawn = (role: string) => (actor: Actor) => 'pawn' in actor.look && actor.look.pawn === role;

test.each(all)('$role, $power power: it is played by its explorer', ({ role, scene }) => {
  expect(scene.actors.some(isPawn(role))).toBe(true);
});

test.each(all)('$role, $power power: everything is over in time to be seen', ({ scene }) => {
  const ends = scene.actors.flatMap(({ moves = [] }) => moves.map((move) => move.at + move.for));
  expect(Math.max(...ends)).toBeLessThanOrEqual(scene.last - 500);
  // Nobody watches a card for longer than that.
  expect(scene.last).toBeLessThanOrEqual(6000);
  expect(scene.still).toBeLessThan(scene.last);
});

test.each(all)('$role, $power power: no piece is in two moves at once', ({ scene }) => {
  for (const { moves = [] } of scene.actors)
    moves.slice(1).forEach((move, index) => {
      expect(move.at).toBeGreaterThanOrEqual(moves[index].at + moves[index].for);
    });
});

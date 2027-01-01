import { BODY, HEAD, PAWN_HEIGHT, PAWN_WIDTH, traceBody } from './profile';

const at = ([x, y]: readonly number[]) => `${Math.abs(x).toFixed(3)} ${y.toFixed(3)}`;

test('a pawn is a little person: the same on both sides, on two feet, its arms away from it', () => {
  const [left, right] = [BODY.filter(([x]) => x < 0), BODY.filter(([x]) => x > 0)];
  expect(left.map(at).sort()).toEqual(right.map(at).sort());
  const feet = BODY.filter(([, y]) => y === 0).map(([x]) => x);
  expect(Math.min(...BODY.map(([, y]) => y))).toBe(0);
  expect(feet.some((x) => x < 0) && feet.some((x) => x > 0) && !feet.includes(0)).toBe(true);
  const widest = BODY.reduce((one, other) => (other[0] > one[0] ? other : one));
  expect(widest[1]).toBeGreaterThan(0.25);
  expect(PAWN_WIDTH).toBeLessThan(PAWN_HEIGHT);
});

test('the head sits on the shoulders, and the outline is one closed line', () => {
  expect(HEAD.high - HEAD.radius).toBeLessThan(Math.max(...BODY.map(([, y]) => y)));
  const starts: number[][] = [];
  const ends: number[][] = [];
  traceBody({
    moveTo: (x, y) => starts.push([x, y]),
    quadraticCurveTo: (_, __, x, y) => ends.push([x, y]),
  });
  expect(starts).toHaveLength(1);
  expect(ends.at(-1)).toEqual(starts[0]);
});

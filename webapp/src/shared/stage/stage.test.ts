import { framesOf, viewOf } from './stage';

const numbers = (frame: Keyframe) => String(frame.transform).match(/-?[\d.]+(?=\))/g);

test('a piece stays where it is until it moves, and after', () => {
  const frames = framesOf({ x: -1 }, [{ at: 500, for: 300, to: { x: 0 } }], 2000);
  expect(frames[0]).toMatchObject({ offset: 0 });
  // The pose it has when it starts to move is the one it had at first.
  const start = frames.find(({ offset }) => offset === 0.25);
  expect(start?.transform).toBe(frames[0].transform);
  expect(frames.at(-1)?.offset).toBe(1);
  expect(frames.at(-1)?.transform).toBe(frames.find(({ offset }) => offset === 0.4)?.transform);
  expect(frames.at(-1)?.transform).not.toBe(frames[0].transform);
});

test('the time of its frames never goes back', () => {
  const frames = framesOf(
    { show: 0 },
    [
      { at: 0, for: 0, to: { show: 1 } },
      { at: 100, for: 400, to: { x: 1 }, arc: 0.4 },
      { at: 500, for: 200, to: { x: 2 } },
    ],
    1000,
  );
  const times = frames.map(({ offset }) => Number(offset));
  expect(times).toEqual([...times].sort((a, b) => a - b));
  expect(Math.min(...times)).toBe(0);
  expect(Math.max(...times)).toBe(1);
});

test('a piece that is carried goes up, and comes down where it lands', () => {
  const frames = framesOf({}, [{ at: 0, for: 400, to: { x: 1 }, arc: 0.5 }], 400);
  const heights = frames.map((frame) => Number(numbers(frame)?.[2]));
  expect(Math.max(...heights)).toBeCloseTo(0.5);
  expect(heights.at(-1)).toBeCloseTo(0);
});

test('who looks goes round the table, and stays there until they move again', () => {
  const frames = viewOf([{ at: 500, for: 300, turn: 20 }], 2000);
  expect(frames.map(({ offset }) => offset)).toEqual([0, 0.25, 0.4, 1]);
  expect(frames[1].transform).toBe(frames[0].transform);
  expect(frames[2].transform).toContain('rotateY(20deg)');
  expect(frames[3].transform).toBe(frames[2].transform);
});

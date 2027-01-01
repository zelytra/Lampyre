import { render } from '@testing-library/react';
import { PowerScene } from './PowerScene';
import { SCENES } from './scenes';

const played: { pause: () => void; cancel: () => void; currentTime: number }[] = [];

beforeEach(() => {
  played.length = 0;
  Element.prototype.animate = vi.fn(() => {
    const playing = { pause: vi.fn(), cancel: vi.fn(), currentTime: 0 };
    played.push(playing);
    return playing as unknown as Animation;
  });
});

afterEach(() => {
  delete (Element.prototype as Partial<Element>).animate;
  vi.unstubAllGlobals();
});

test('a scene starts again when it is over, and stops with the card', () => {
  const { unmount } = render(<PowerScene role="climber" power="first" />);
  expect(Element.prototype.animate).toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ duration: SCENES.climber.first.last, iterations: Infinity }),
  );
  expect(played[0].pause).not.toHaveBeenCalled();
  unmount();
  for (const { cancel } of played) expect(cancel).toHaveBeenCalled();
});

test('who wants no motion sees the moment that tells the power, and nothing moves', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  render(<PowerScene role="climber" power="first" />);
  expect(played.length).toBeGreaterThan(0);
  for (const { pause, currentTime } of played) {
    expect(pause).toHaveBeenCalled();
    expect(currentTime).toBe(SCENES.climber.first.still);
  }
});

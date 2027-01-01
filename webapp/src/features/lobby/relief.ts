const RINGS = 9;
const POINTS = 48;

/** The lines of a survey behind a portrait, in a box of 100 by 80: each card has its own ground. */
export function reliefOf(seed: number): string {
  // The further from the top of the hill, the less round the line.
  const ring = (index: number) => {
    const size = 7 + index * 7.5;
    const points = Array.from({ length: POINTS }, (_, step) => {
      const angle = (step / POINTS) * Math.PI * 2;
      const bump =
        Math.sin(angle * 2 + seed * 1.7) * 0.16 +
        Math.sin(angle * 3 + seed * 2.9 + index * 0.25) * 0.1 +
        Math.sin(angle * 5 + seed * 0.8 - index * 0.35) * 0.045;
      const far = size * (1 + bump);
      const x = 50 + Math.sin(seed * 2.3) * 14 + Math.cos(angle) * far * 1.25;
      const y = 40 + Math.cos(seed * 1.3) * 8 + Math.sin(angle) * far;
      return `${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    return `M${points.join('L')}Z`;
  };
  return Array.from({ length: RINGS }, (_, index) => ring(index)).join('');
}

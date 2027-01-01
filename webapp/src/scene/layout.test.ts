import { APOTHEM, prowlerSpot, standingSpot } from './layout';

const apart = ([ax, az]: readonly number[], [bx, bz]: readonly number[]) =>
  Math.hypot(ax - bx, az - bz);

it('stands alone in the middle of a room', () => {
  expect(standingSpot(0, 1)).toEqual([0, 0]);
  expect(prowlerSpot(0, 1, false)).toEqual([0, 0]);
});

it.each([1, 2, 6])('leaves room for %i explorers next to a prowler', (total) => {
  for (let index = 0; index < total; index += 1) {
    const spot = standingSpot(index, total, true);
    expect(apart(spot, prowlerSpot(0, 1, true))).toBeGreaterThan(0.45);
    expect(Math.abs(spot[1])).toBeLessThan(APOTHEM - 0.15);
  }
});

it('keeps three prowlers of one room apart', () => {
  const spots = [0, 1, 2].map((index) => prowlerSpot(index, 3, false));
  expect(apart(spots[0], spots[1])).toBeGreaterThan(0.5);
  expect(apart(spots[1], spots[2])).toBeGreaterThan(0.5);
});

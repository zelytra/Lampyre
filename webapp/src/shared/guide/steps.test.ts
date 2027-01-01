import en from '../../i18n/locales/guide.en.json';
import fr from '../../i18n/locales/guide.fr.json';
import { overlaps, overAt } from '../stage/timing';
import { STEPS } from './steps';

const all = STEPS.map((step) => ({ id: step.id, step }));

test.each(all)('$id: each line has its moment in the picture', ({ id, step }) => {
  const { beats, scene } = step;
  for (const texts of [fr, en]) expect(texts.steps[id].lines).toHaveLength(beats.length);
  expect(beats[0]).toBe(0);
  // Each one has time to be read before the next.
  const ends = [...beats.slice(1), scene.last];
  beats.forEach((beat, index) => expect(ends[index] - beat).toBeGreaterThanOrEqual(1500));
});

test.each(all)('$id: everything is over in time to be seen', ({ step: { scene } }) => {
  expect(overAt(scene)).toBeLessThanOrEqual(scene.last - 500);
  expect(scene.last).toBeLessThanOrEqual(14000);
  expect(scene.still).toBeLessThan(scene.last);
});

test.each(all)('$id: no piece is in two moves at once', ({ step: { scene } }) => {
  expect(overlaps(scene)).toEqual([]);
});

import en from '../i18n/locales/en.json';
import fr from '../i18n/locales/fr.json';
import source from '../protocol/Role.ts?raw';
import { ROLES } from './roles';

test('the ranks written on the cards are those of the engine', () => {
  const engine = [...source.matchAll(/"(\w+)"/g)].map(([, role]) => role);
  expect(ROLES).toEqual(engine);
  ROLES.forEach((role, index) => {
    // A prowler never goes for a scout.
    const rank = role === 'scout' ? undefined : `${index + 1}`;
    for (const { role: roles } of [fr, en]) expect(roles[role].rank.match(/\d/)?.[0]).toBe(rank);
  });
});

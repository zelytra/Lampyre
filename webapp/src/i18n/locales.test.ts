import en from './locales/en.json';
import fr from './locales/fr.json';
import guideEn from './locales/guide.en.json';
import guideFr from './locales/guide.fr.json';

const TEXTS = [
  { texts: 'the game', english: en, french: fr },
  { texts: 'the tutorial', english: guideEn, french: guideFr },
];

const keysOf = (node: object, prefix = ''): string[] =>
  Object.entries(node).flatMap(([key, value]) =>
    typeof value === 'object' ? keysOf(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  );

const placeholders = (node: object): string[] =>
  Object.values(node).flatMap((value) =>
    typeof value === 'object'
      ? placeholders(value)
      : [
          [...String(value).matchAll(/{{(\w+)}}/g)]
            .map(([, name]) => name)
            .sort()
            .join(),
        ],
  );

test.each(TEXTS)('$texts: both locales have the same keys', ({ english, french }) => {
  expect(keysOf(english)).toEqual(keysOf(french));
});

test.each(TEXTS)('$texts: both locales interpolate the same values', ({ english, french }) => {
  expect(placeholders(english)).toEqual(placeholders(french));
});

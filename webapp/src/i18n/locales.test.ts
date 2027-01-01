import en from './locales/en.json';
import fr from './locales/fr.json';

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

test('both locales have the same keys', () => {
  expect(keysOf(en)).toEqual(keysOf(fr));
});

test('both locales interpolate the same values', () => {
  expect(placeholders(en)).toEqual(placeholders(fr));
});

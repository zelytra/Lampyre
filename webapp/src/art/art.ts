import type { Echo } from '../protocol/Echo';
import type { Role } from '../protocol/Role';

/** Where a picture goes. It is also its path in `pack`, without the extension. */
export type Place = `echo/${Echo}` | `role/${Role}`;

// Never inlined: the bundle must not grow with the pictures.
const FILES = import.meta.glob<string>('./pack/**/*.{webp,png,jpg}', {
  eager: true,
  import: 'default',
  query: '?url&no-inline',
});

export function findArt(files: Record<string, string>, place: Place): string | undefined {
  const found = Object.keys(files).find((path) => path.startsWith(`./pack/${place}.`));
  return found && files[found];
}

/** The supplied picture for `place`. Without one, the caller draws its own. */
export const artOf = (place: Place) => findArt(FILES, place);

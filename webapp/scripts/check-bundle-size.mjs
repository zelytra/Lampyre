// Fails the build when what a visitor downloads grows past its budget. Figures are gzipped, as
// nginx sends them. The rule is the measurement plus about 15%: raising a budget is a decision
// that is made here, in the diff, with its reason in the pull request.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const ASSETS = new URL('../dist/assets/', import.meta.url);

const BUDGETS = [
  // Measured at 134 kB: React, the router, the translations, the store, and the print of the tiles,
  // which the home page shows.
  { name: 'first screen', match: /^index-.*\.(js|css)$/, limit: 135 },
  // Measured at 276 kB, nearly all of it three.js. Fetched from the lobby, never from the home.
  { name: '3D board', match: /^PlayScreen-.*\.(js|css)$/, limit: 317 },
];

const files = readdirSync(ASSETS);
let failed = false;
for (const { name, match, limit } of BUDGETS) {
  const found = files.filter((file) => match.test(file));
  const size = found.reduce(
    (sum, file) => sum + gzipSync(readFileSync(new URL(file, ASSETS))).length / 1000,
    0,
  );
  const ok = found.length > 0 && size <= limit;
  failed ||= !ok;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${size.toFixed(1)} kB of ${limit} kB`);
}
process.exit(failed ? 1 : 0);

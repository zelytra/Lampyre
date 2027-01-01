// Fails the build when what a visitor downloads grows past its budget. Figures are gzipped, as
// nginx sends them. The rule is the measurement plus about 15%: raising a budget is a decision
// that is made here, in the diff, with its reason in the pull request.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const ASSETS = new URL('../dist/assets/', import.meta.url);

const BUDGETS = [
  // Measured at 125 kB: React, the router, the translations and the store.
  { name: 'first screen', match: /^index-.*\.(js|css)$/, limit: 135 },
  // Measured at 341 kB, nearly all of it three.js. Fetched from the lobby, never from the home.
  { name: '3D board', match: /^PlayScreen-.*\.(js|css)$/, limit: 360 },
  // Measured at 2,776 kB: nine characters, their skeletons and animations for two thirds of it, the
  // rock of the cave for the rest. Fetched with the board, which is drawn without waiting.
  { name: '3D models', match: /\.glb$/, limit: 3190 },
  // Measured at 835 kB for the eight of them. A game fetches those of its explorers, six at most.
  { name: 'explorers’ pictures', match: /^explorers-.*\.webp$/, limit: 960 },
  // Measured at 435 kB: the cave behind the menus, in four sizes of which a screen fetches one (130 kB
  // at most), the eight portraits of the lobby and the rim of rock around the board.
  {
    name: 'pictures of the menus',
    match: /^(cave|rim|diver|scout|geologist|engineer|climber|medic|bodyguard|leader)-.*\.webp$/,
    limit: 500,
  },
  // Measured at 146 kB: the grain of the rock and the hide of the prowler.
  { name: 'cave pictures', match: /^(rooms|prowler)-.*\.webp$/, limit: 160 },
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

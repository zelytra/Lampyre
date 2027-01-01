import { findArt } from './art';

const files = {
  './pack/echo/flood.webp': '/flood.webp',
  './pack/echo/prowl-old.webp': '/old.webp',
  './pack/role/herbalist.png': '/herbalist.png',
};

test('a picture is found by its place, whatever its format', () => {
  expect(findArt(files, 'echo/flood')).toBe('/flood.webp');
  expect(findArt(files, 'role/herbalist')).toBe('/herbalist.png');
});

test('a place without a picture, or with a misnamed one, has none', () => {
  expect(findArt(files, 'echo/silence')).toBeUndefined();
  expect(findArt(files, 'echo/prowl')).toBeUndefined();
});

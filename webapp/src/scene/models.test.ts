import type { Role } from '../protocol/Role';
import { ROLE_COLOR } from '../shared/roleColor';
import { MOVES, PROWLER_MOVES } from './gestures';
import explorers from './models/explorers.glb?inline';
import breach from './models/breach.glb?inline';
import descent from './models/descent.glb?inline';
import prowler from './models/prowler.glb?inline';
import rooms from './models/rooms.glb?inline';
import rubble from './models/rubble.glb?inline';
import { SKINS } from './skins';

interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { attributes: Record<string, number> }[] }[];
  animations?: { name: string }[];
  images?: unknown[];
  extensionsRequired?: string[];
}

/** The description at the head of a .glb file: what it holds, without what it looks like. */
function read(inlined: string): Gltf {
  const bytes = Uint8Array.from(atob(inlined.split(',')[1]), (char) => char.charCodeAt(0));
  const length = new DataView(bytes.buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
}

describe('the explorers', () => {
  const model = read(explorers);

  it('have a figure for each role', () => {
    const figures = model.nodes.filter(({ mesh }) => mesh !== undefined).map(({ name }) => name);
    expect(figures.sort()).toEqual(Object.keys(ROLE_COLOR).sort());
  });

  it('wear a picture each, and know how to lay it on', () => {
    expect(Object.keys(SKINS).sort()).toEqual(Object.keys(ROLE_COLOR).sort());
    for (const role of Object.keys(SKINS) as Role[]) expect(SKINS[role]).toContain(role);
    const parts = model.meshes.flatMap(({ primitives }) => primitives);
    expect(parts.every(({ attributes }) => 'TEXCOORD_0' in attributes)).toBe(true);
  });

  it('know every move the game asks for', () => {
    expect(model.animations?.map(({ name }) => name)).toEqual(expect.arrayContaining([...MOVES]));
  });
});

it('the prowler knows every move the game asks for', () => {
  const moves = read(prowler).animations?.map(({ name }) => name);
  expect(moves).toEqual(expect.arrayContaining([...PROWLER_MOVES]));
});

it('the opening has its lift, its cable and its shaft', () => {
  const pieces = read(descent).nodes.filter(({ mesh }) => mesh !== undefined);
  expect(pieces.map(({ name }) => name).sort()).toEqual(['cable', 'cage', 'shaft']);
});

// The policy of the site refuses a decoder in WebAssembly, and a picture read out of a model.
it.each([
  ['explorers', explorers],
  ['prowler', prowler],
  ['rooms', rooms],
  ['rubble', rubble],
  ['breach', breach],
  ['descent', descent],
])('%s loads under the policy of the site', (_, file) => {
  const { images = [], extensionsRequired = [] } = read(file);
  expect(images).toEqual([]);
  expect(extensionsRequired.filter((name) => name !== 'KHR_mesh_quantization')).toEqual([]);
});

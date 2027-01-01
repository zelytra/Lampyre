import {
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  IcosahedronGeometry,
  LatheGeometry,
  Path,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { BRIM, HEAD, LAMP, traceBody } from '../shared/profile';
import { APOTHEM, randomFrom, SLIP_HALF, THICK } from './layout';

/** Every piece of the box, cut once and used for the whole game. */

/** A tile is a little smaller than its place: a thin gap shows where one ends. */
export const HALF = APOTHEM * 0.985;
const ROUND = 0.1;
const BEVEL = 0.012;

function square(half: number, round: number) {
  const shape = new Shape();
  const [from, to] = [-half, half];
  shape.moveTo(from + round, from);
  shape.lineTo(to - round, from).quadraticCurveTo(to, from, to, from + round);
  shape.lineTo(to, to - round).quadraticCurveTo(to, to, to - round, to);
  shape.lineTo(from + round, to).quadraticCurveTo(from, to, from, to - round);
  shape.lineTo(from, from + round).quadraticCurveTo(from, from, from + round, from);
  return shape;
}

/** Lays what is drawn upright down on the table, its top at the height `y`. */
const lay = (geometry: BufferGeometry, y = 0) => geometry.rotateX(-Math.PI / 2).translate(0, y, 0);

export const TILE_BODY = lay(
  new ExtrudeGeometry(square(HALF - BEVEL, ROUND), {
    depth: THICK - 2 * BEVEL,
    bevelSize: BEVEL,
    bevelThickness: BEVEL,
    bevelSegments: 2,
    curveSegments: 5,
  }),
  BEVEL - THICK,
);

export const TILE_FACE = (() => {
  const face = new ShapeGeometry(square(HALF - BEVEL, ROUND), 5);
  const { position, uv } = face.attributes;
  for (let index = 0; index < position.count; index += 1) {
    const [x, y] = [position.getX(index), position.getY(index)];
    uv.setXY(index, x / (2 * HALF) + 0.5, y / (2 * HALF) + 0.5);
  }
  return lay(face, 0.002);
})();

/** How thick the wood of a pawn is, and how much its edges are rounded off. */
const WOOD = 0.21;
const SOFT = 0.055;
const LINE = 0.018;

/** A little person cut out of thick wood, with a ball for a head and a helmet on it. */
export const PAWN_BODY = (() => {
  const shape = new Shape();
  traceBody(shape);
  const body = new ExtrudeGeometry(shape, {
    depth: WOOD - 2 * SOFT,
    bevelSize: SOFT,
    bevelOffset: -SOFT,
    bevelThickness: SOFT,
    bevelSegments: 5,
    curveSegments: 6,
  }).translate(0, 0, SOFT - WOOD / 2);
  const head = new SphereGeometry(HEAD.radius, 28, 20).translate(0, HEAD.high, 0).toNonIndexed();
  const brim = new SphereGeometry(BRIM.radius, 28, 10)
    .scale(1, 0.13, 1)
    .translate(0, BRIM.high, 0)
    .toNonIndexed();
  return toCreasedNormals(mergeGeometries([body, head, brim]), 0.9);
})();

/** The lamp of the helmet, which says where they look. */
export const PAWN_LAMP = new CylinderGeometry(LAMP.radius, LAMP.radius, 0.06, 20)
  .rotateX(Math.PI / 2)
  .translate(0, LAMP.high, Math.sqrt(HEAD.radius ** 2 - (LAMP.high - HEAD.high) ** 2));

/** The same a little larger, to be seen from the inside: a line of ink around the pawn. */
export const PAWN_INK = (() => {
  const geometry = PAWN_BODY.clone();
  const { position, normal } = geometry.attributes;
  for (let index = 0; index < position.count; index += 1) {
    position.setXYZ(
      index,
      position.getX(index) + normal.getX(index) * LINE,
      position.getY(index) + normal.getY(index) * LINE,
      position.getZ(index) + normal.getZ(index) * LINE,
    );
  }
  return geometry;
})();

export const PAWN_BACK = -WOOD / 2;

/** A flat piece with the edge of a puddle, from `low` to `high`. */
function puddle(radius: number, low: number, high: number) {
  const shape = new Shape();
  shape.setFromPoints(
    Array.from({ length: 72 }, (_, index) => {
      const angle = (index / 72) * Math.PI * 2;
      const far = radius * (1 + 0.045 * Math.sin(angle * 5 + 1) + 0.03 * Math.sin(angle * 9));
      return new Vector2(Math.cos(angle) * far, Math.sin(angle) * far);
    }),
  );
  const soft = { bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 };
  const thick = high - low - 2 * soft.bevelThickness;
  return lay(new ExtrudeGeometry(shape, { depth: thick, ...soft }), low + soft.bevelThickness);
}

/** The token of a flood: a puddle with rings in the water, in two tones. */
export const FLOOD = {
  water: mergeGeometries([puddle(0.46, 0, 0.06), puddle(0.25, 0.08, 0.13)]),
  rings: mergeGeometries([puddle(0.35, 0.05, 0.095), puddle(0.13, 0.12, 0.165)]),
} as const;

/** The token of a cave-in: a round of stones, one against the other. */
export const RUBBLE = (() => {
  const random = randomFrom(7);
  const stones = Array.from({ length: 26 }, (_, index) => {
    // As the seeds of a sunflower: it fills the round without a row to be seen.
    const far = 0.43 * Math.sqrt((index + 0.5) / 26);
    const angle = index * 2.4;
    return new IcosahedronGeometry(0.085 + random() * 0.035, 0)
      .rotateX(random() * 3)
      .rotateY(random() * 3)
      .scale(1.1, 0.8, 1)
      .translate(Math.cos(angle) * far, 0.1 + 0.07 * (1 - far / 0.43), Math.sin(angle) * far);
  });
  return { base: puddle(0.48, 0, 0.07), stones: mergeGeometries(stones) } as const;
})();

/** The token of the gas: a low cloud, all in puffs. */
export const GAS = mergeGeometries(
  [
    [-0.27, 0.04, 0.2],
    [-0.08, -0.14, 0.24],
    [0.18, -0.08, 0.21],
    [0.32, 0.09, 0.16],
    [0.03, 0.12, 0.23],
    [-0.18, 0.2, 0.15],
  ].map(([x, z, far]) => new SphereGeometry(far, 22, 14).scale(1, 0.55, 1).translate(x, 0.06, z)),
);

/** A slip, a small tile of thinner board, as wide as a passage and lying across a border. */
export const SLIP = (() => {
  const [half, thick] = [SLIP_HALF, 0.03];
  const face = new ShapeGeometry(square(half, 0.05), 5);
  const { position, uv } = face.attributes;
  for (let index = 0; index < position.count; index += 1)
    uv.setXY(
      index,
      position.getX(index) / (2 * half) + 0.5,
      position.getY(index) / (2 * half) + 0.5,
    );
  const body = new ExtrudeGeometry(square(half, 0.05), { depth: thick, bevelEnabled: false });
  return { body: lay(body, 0.004), face: lay(face, 0.006 + thick) } as const;
})();

/** A black thing on six legs, carved in one block. */
export const PROWLER_BODY = (() => {
  const body = new SphereGeometry(0.2, 24, 16).scale(1, 0.72, 1.12).translate(0, 0.36, 0);
  const legs = [0.5, 1.45, 2.45].flatMap((angle) =>
    [-1, 1].map((side) => {
      const [x, z] = [Math.sin(angle) * side, Math.cos(angle)];
      const path = new CatmullRomCurve3([
        new Vector3(x * 0.12, 0.36, z * 0.14),
        new Vector3(x * 0.3, 0.56, z * 0.28),
        new Vector3(x * 0.4, 0.3, z * 0.38),
        new Vector3(x * 0.46, 0, z * 0.44),
      ]);
      return new TubeGeometry(path, 14, 0.032, 7);
    }),
  );
  const fangs = [-1, 1].map((side) =>
    new ConeGeometry(0.028, 0.13, 8).rotateX(Math.PI).translate(side * 0.06, 0.25, 0.19),
  );
  return mergeGeometries([body, ...legs, ...fangs]);
})();

export const EYES = mergeGeometries(
  [-1, 1].map((side) => new SphereGeometry(0.036, 12, 10).translate(side * 0.075, 0.41, 0.2)),
);

/** The ring laid under whoever plays. */
export const RING = (() => {
  const shape = new Shape().absarc(0, 0, 0.36, 0, Math.PI * 2);
  shape.holes.push(new Path().absarc(0, 0, 0.255, 0, Math.PI * 2, true));
  return lay(
    new ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false, curveSegments: 32 }),
    0.003,
  );
})();

/** The cover put over whoever hides. */
export const COVER = new LatheGeometry(
  [
    [0.3, 0],
    [0.3, 0.55],
    [0.26, 0.76],
    [0.15, 0.89],
    [0, 0.93],
  ].map(([wide, high]) => new Vector2(wide, high)),
  32,
);

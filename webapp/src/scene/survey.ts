import { isOpen, SIDES } from '../game/grid';
import type { Feature } from '../protocol/Feature';
import { PIPS } from '../shared/pips';
import { angleOf, APOTHEM, randomFrom, SLIP_HALF, type Spot, turnedBy } from './layout';
import { INK, MARK, PAINT } from './palette';

/**
 * What is printed on a tile: a caver's survey, seen from above. The tile goes from -1 to 1 both ways,
 * east to the right and south to the bottom.
 */
export interface Print {
  feature: Feature;
  openings: number;
  slope: number | null;
  breaks: readonly number[] | null;
}

/** Half of how wide a passage is where two tiles meet. */
export const EDGE = 0.34;
/** The same in the middle of a crevice. */
const TIGHT = 0.1;
/** How far a passage is straight before it leaves the tile: it has to go on in the next one. */
const STRAIGHT = 0.86;

/**
 * The light of the ground, in the middle of the room and at its ends: it tells the kind of room from
 * across the table, and all of it stays in the blues of the cave, but for the green of the gas
 * and the daylight of the way out.
 */
const GROUND: Record<Feature, readonly [middle: string, ends: string]> = {
  lift: ['#7f9dab', '#3d6a80'],
  gallery: ['#c4f3f5', '#3f9fb8'],
  basin: ['#4f97b8', '#2a6f98'],
  spores: ['#d9f59b', '#3f8f52'],
  fault: ['#c0d9de', '#4a7d8e'],
  den: ['#a9ced4', '#2d6679'],
  squeeze: ['#aeeadb', '#2f8d86'],
  ledge: ['#aeeadb', '#2f8d86'],
  slide: ['#aeeadb', '#2f8d86'],
  rough: ['#aeeadb', '#2f8d86'],
  skylight: ['#f0e07c', '#5b9f92'],
};

/** The ground of a room: a chamber, and a passage to each open side. They overlap. */
export function floorOf({ feature, openings }: Print, seed: number): Spot[][] {
  const random = randomFrom(seed);
  const jitter = (by: number) => (random() - 0.5) * 2 * by;
  const tight = feature === 'squeeze';
  const size = tight ? 0.2 : 0.62;
  const chamber: Spot[] = Array.from({ length: 22 }, (_, index) => {
    const angle = (index / 22) * Math.PI * 2;
    const far = size * (1 + jitter(tight ? 0.2 : 0.11));
    return [Math.cos(angle) * far, Math.sin(angle) * far];
  });
  const passages = SIDES.filter((dir) => isOpen(openings, dir)).map((dir) => {
    const width = (at: number) => {
      if (at >= STRAIGHT) return EDGE;
      const narrow = tight ? TIGHT + Math.max(at - 0.45, 0) ** 1.5 * 0.9 : EDGE * 0.94;
      return narrow + jitter(tight ? 0.015 : 0.045);
    };
    const steps = [0, 0.16, 0.32, 0.48, 0.64, 0.76, STRAIGHT, 1];
    const left = steps.map((at): Spot => [at, -width(at)]);
    const right = steps.map((at): Spot => [at, width(at)]).reverse();
    return [...left, ...right].map((spot) => turnedBy(dir, spot));
  });
  return [chamber, ...passages];
}

type Pen = CanvasRenderingContext2D;

function trace(pen: Pen, spots: readonly Spot[], closed = true) {
  pen.beginPath();
  spots.forEach(([x, z], index) => (index ? pen.lineTo(x, z) : pen.moveTo(x, z)));
  if (closed) pen.closePath();
}

function disc(pen: Pen, x: number, z: number, radius: number, fill: string, squash = 1) {
  pen.beginPath();
  pen.ellipse(x, z, radius, radius * squash, 0, 0, Math.PI * 2);
  pen.fillStyle = fill;
  pen.fill();
}

const outline = (pen: Pen, width = 0.035, color: string = INK.line) => {
  pen.lineWidth = width;
  pen.strokeStyle = color;
  pen.stroke();
};

/** An arrow that goes to the east, for what is only crossed one way. */
function arrow(pen: Pen, from: number, to: number, color: string) {
  pen.beginPath();
  pen.moveTo(from, 0);
  pen.lineTo(to - 0.04, 0);
  pen.moveTo(to - 0.17, -0.15);
  pen.lineTo(to, 0);
  pen.lineTo(to - 0.17, 0.15);
  outline(pen, 0.14, INK.line);
  outline(pen, 0.075, color);
}

/** A cloud of gas: a few puffs in one line of ink, and a curl of smoke. */
function cloud(pen: Pen, x: number, z: number, size: number) {
  const puffs = [
    [-0.62, 0.12, 0.42],
    [-0.2, -0.24, 0.5],
    [0.34, -0.14, 0.44],
    [0.68, 0.16, 0.34],
    [0.05, 0.2, 0.46],
  ].map(([dx, dz, far]) => [x + dx * size, z + dz * size, far * size]);
  for (const [dx, dz, far] of puffs) disc(pen, dx, dz, far + 0.032, INK.line);
  for (const [dx, dz, far] of puffs) disc(pen, dx, dz, far, PAINT.gas);
  for (const [dx, dz, far] of puffs)
    disc(pen, dx - far * 0.2, dz - far * 0.26, far * 0.5, 'rgb(214 255 150 / 45%)');
  pen.beginPath();
  pen.arc(x, z, size * 0.3, 2.6, 6.9);
  pen.arc(x + size * 0.1, z + size * 0.06, size * 0.14, 0.6, 3.6);
  outline(pen, 0.028, '#21501f');
}

/** A spike of stone that comes out of the ground, seen from the front. */
function stalagmite(pen: Pen, x: number, z: number, size: number, random: () => number) {
  const [half, tip] = [size * (0.3 + random() * 0.08), x + (random() - 0.5) * size * 0.16];
  const top = z - size * 1.5;
  disc(pen, x + half * 0.5, z + 0.02, half * 1.7, 'rgb(4 20 28 / 45%)', 0.42);
  const side = (from: number, to: number) => {
    pen.moveTo(x + from, z);
    pen.quadraticCurveTo(x + from * 0.42, z - size * 0.55, tip, top);
    pen.quadraticCurveTo(x + to * 0.42, z - size * 0.55, x + to, z);
    pen.quadraticCurveTo(x + (from + to) / 2, z + half * 0.55, x + from, z);
  };
  pen.beginPath();
  side(-half, half);
  pen.fillStyle = '#8db6c4';
  pen.fill();
  pen.beginPath();
  side(half * 0.1, half);
  pen.fillStyle = '#3c6579';
  pen.fill();
  pen.beginPath();
  side(-half, half);
  outline(pen, 0.036);
  // The rings that the water has left.
  for (const part of [0.3, 0.55]) {
    const wide = half * (1 - part) * 0.72;
    trace(
      pen,
      [
        [x - wide, z - size * 1.5 * part],
        [x - wide * 0.1, z - size * 1.5 * part + 0.018],
      ],
      false,
    );
    outline(pen, 0.018);
  }
}

/** Cracks that run through the room, and the two faces of the die that bring it down. */
function fault(pen: Pen, breaks: readonly number[], random: () => number) {
  for (const start of [0.35, 2.5, 4.4]) {
    const line: Spot[] = [[0.02, 0.02]];
    let angle = start;
    for (let step = 1; step <= 5; step += 1) {
      angle += (random() - 0.5) * 1.3;
      const [x, z] = line[step - 1];
      line.push([x + Math.cos(angle) * 0.13, z + Math.sin(angle) * 0.13]);
    }
    trace(pen, line, false);
    outline(pen, 0.045);
  }
  breaks.forEach((face, index) => {
    const [x, z, half] = [0.53 + index * 0.3, 0.77, 0.125];
    pen.beginPath();
    pen.roundRect(x - half, z - half, half * 2, half * 2, 0.045);
    pen.fillStyle = INK.die;
    pen.fill();
    outline(pen, 0.025);
    for (const [column, row] of PIPS[face])
      disc(pen, x + (column - 1) * 0.07, z + (row - 1) * 0.07, 0.024, INK.line);
  });
}

function den(pen: Pen) {
  const breath = pen.createRadialGradient(0, 0, 0.25, 0, 0, 0.72);
  breath.addColorStop(0, 'rgb(190 40 28 / 75%)');
  breath.addColorStop(1, 'rgb(190 40 28 / 0%)');
  pen.fillStyle = breath;
  pen.fillRect(-0.72, -0.72, 1.44, 1.44);
  disc(pen, 0, 0, 0.42, INK.line, 0.9);
  disc(pen, 0, 0.03, 0.33, '#02070b', 0.86);
  for (const side of [-1, 1]) {
    pen.beginPath();
    pen.ellipse(side * 0.12, 0, 0.07, 0.035, side * 0.45, 0, Math.PI * 2);
    pen.fillStyle = PAINT.eyes;
    pen.fill();
  }
  // Scratches around the hole.
  for (const turn of [0.8, 2.2, 3.9, 5.4]) {
    for (const aside of [-0.07, 0, 0.07]) {
      const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
      trace(
        pen,
        [0.44, 0.58].map((far): Spot => [cos * far - sin * aside, sin * far + cos * aside]),
        false,
      );
      outline(pen, 0.025);
    }
  }
}

/** A ragged round, for what has no straight edge in a cave. */
const ragged = (size: number, squash: number, rough: number, random: () => number) =>
  Array.from({ length: 30 }, (_, index): Spot => {
    const angle = (index / 30) * Math.PI * 2;
    const far = size + (random() - 0.5) * rough;
    return [Math.cos(angle) * far, Math.sin(angle) * far * squash];
  });

/** A stone with a side in the light. */
function stone(pen: Pen, x: number, z: number, size: number, random: () => number) {
  const turn = random() * Math.PI;
  const edge = Array.from({ length: 7 }, (_, corner): Spot => {
    const angle = turn + (corner / 7) * Math.PI * 2;
    const far = size * (0.82 + random() * 0.36);
    return [x + Math.cos(angle) * far, z + Math.sin(angle) * far * 0.82];
  });
  trace(pen, edge);
  pen.fillStyle = '#28516a';
  pen.fill();
  outline(pen, 0.028);
  disc(pen, x - size * 0.22, z - size * 0.26, size * 0.42, 'rgb(170 226 240 / 50%)', 0.7);
}

/** Water that glows from below, in a round of fallen stones. Its rings are for the token of a flood. */
function basin(pen: Pen, random: () => number) {
  const halo = pen.createRadialGradient(0, 0, 0.3, 0, 0, 0.78);
  halo.addColorStop(0, 'rgb(74 220 245 / 70%)');
  halo.addColorStop(1, 'rgb(74 220 245 / 0%)');
  pen.fillStyle = halo;
  pen.fillRect(-0.78, -0.78, 1.56, 1.56);
  trace(pen, ragged(0.43, 0.94, 0.07, random));
  const water = pen.createRadialGradient(-0.06, -0.04, 0.05, 0, 0, 0.46);
  water.addColorStop(0, '#b5fbff');
  water.addColorStop(0.55, '#54dcf0');
  water.addColorStop(1, PAINT.water);
  pen.fillStyle = water;
  pen.fill();
  outline(pen, 0.05);
  // Glints, and the stones that come out of the water.
  for (const [x, z, wide] of [
    [-0.2, -0.16, 0.13],
    [0.1, 0.2, 0.15],
    [0.2, -0.06, 0.09],
  ]) {
    pen.beginPath();
    pen.moveTo(x - wide, z);
    pen.quadraticCurveTo(x, z - 0.05, x + wide, z);
    outline(pen, 0.022, '#eaffff');
  }
  stone(pen, 0.13, -0.24, 0.05, random);
  stone(pen, -0.2, 0.13, 0.06, random);
  stone(pen, 0.27, 0.1, 0.04, random);
  for (let index = 0; index < 23; index += 1) {
    const angle = (index / 23) * Math.PI * 2 + random() * 0.12;
    const far = 0.47 + random() * 0.07;
    const size = 0.045 + random() * 0.045;
    stone(pen, Math.cos(angle) * far, Math.sin(angle) * far * 0.94, size, random);
  }
}

/**
 * A wall is by the side of the tile it gives on to, and not in the middle of the room: the slip of its
 * rope is laid there, and goes on with the drawing.
 */
export const WALL = { foot: 0.08, top: 0.9 } as const;

/** The wall of a ledge: its lip, over there, takes the light, and its foot is in the dark. */
function ledge(pen: Pen, random: () => number) {
  // The shadow of the wall on the ground.
  const shade = pen.createLinearGradient(WALL.foot - 0.28, 0, WALL.foot + 0.14, 0);
  shade.addColorStop(0, 'rgb(4 16 24 / 0%)');
  shade.addColorStop(1, 'rgb(4 16 24 / 80%)');
  pen.fillStyle = shade;
  pen.fillRect(WALL.foot - 0.28, -0.8, 0.5, 1.6);
  // Spurs and gullies, one after the other: a spur stands out at the foot of the wall.
  let z = -0.86;
  const lines = Array.from({ length: 13 }, (_, index) => {
    const spur = index % 2 === 1;
    // It opens out on the way down, from the passage to the room.
    const lip: Spot = [WALL.top + (random() - 0.5) * 0.08, z * 0.52];
    const back = spur ? random() * 0.1 : 0.18 + random() * 0.1;
    const foot: Spot = [WALL.foot + back, z + (random() - 0.5) * 0.08];
    z += 0.1 + random() * 0.09;
    return { spur, lip, foot };
  });
  lines.slice(1).forEach((line, index) => {
    const before = lines[index];
    trace(pen, [before.lip, line.lip, line.foot, before.foot]);
    const side = pen.createLinearGradient(WALL.top, 0, WALL.foot, 0);
    // The light comes from the north.
    side.addColorStop(0, line.spur ? '#a4d6e2' : '#3b7288');
    side.addColorStop(0.28, line.spur ? '#4d8ba1' : '#173c50');
    side.addColorStop(1, line.spur ? '#1b455a' : '#061621');
    pen.fillStyle = side;
    pen.fill();
    outline(pen, 0.018, 'rgb(3 12 18 / 55%)');
  });
  // Breaks in the rock, across the spurs.
  for (let chip = 0; chip < 15; chip += 1) {
    const [x, from] = [WALL.foot + 0.14 + random() * 0.6, random() * 1.1 - 0.55];
    trace(
      pen,
      [
        [x, from],
        [x + (random() - 0.5) * 0.07, from + 0.05 + random() * 0.05],
        [x + (random() - 0.5) * 0.09, from + 0.1 + random() * 0.06],
      ],
      false,
    );
    outline(pen, 0.018, 'rgb(3 12 18 / 75%)');
  }
  const foot = lines.map((line) => line.foot);
  trace(pen, foot, false);
  outline(pen, 0.05);
  const lip = lines.map((line) => line.lip);
  trace(pen, lip, false);
  outline(pen, 0.1);
  trace(pen, lip, false);
  outline(pen, 0.045, '#d8f8ff');
  for (const [x, at, size] of [
    [-0.06, -0.42, 0.05],
    [-0.03, 0.44, 0.06],
    [-0.14, 0.35, 0.035],
  ])
    stone(pen, x, at, size, random);
  arrow(pen, -0.36, 0.1, MARK.danger);
}

/** A slope worn smooth and wet: it shines, and fans out as it goes down. */
function slide(pen: Pen, random: () => number) {
  const fan = (aside: number) => {
    pen.moveTo(-WALL.top, aside * 0.8);
    pen.bezierCurveTo(-0.55, aside * 0.82, -0.25, aside, 0.2, aside * 1.3);
  };
  pen.beginPath();
  fan(-0.44);
  pen.quadraticCurveTo(0.32, 0, 0.2, 0.44 * 1.3);
  pen.bezierCurveTo(-0.25, 0.44, -0.55, 0.44 * 0.82, -WALL.top, 0.44 * 0.8);
  pen.closePath();
  const wet = pen.createLinearGradient(-WALL.top, 0, 0.26, 0);
  wet.addColorStop(0, '#103349');
  wet.addColorStop(0.45, '#2f7f97');
  wet.addColorStop(1, '#8fe0e2');
  pen.fillStyle = wet;
  pen.fill();
  outline(pen, 0.045);
  for (let streak = 0; streak < 13; streak += 1) {
    pen.beginPath();
    fan(-0.38 + (streak / 12) * 0.76 + (random() - 0.5) * 0.03);
    const light = streak % 3 !== 1;
    outline(pen, light ? 0.016 : 0.03, light ? 'rgb(214 250 255 / 62%)' : 'rgb(5 24 36 / 50%)');
  }
  // The edge one falls from.
  const lip = Array.from({ length: 9 }, (_, index): Spot => [
    -WALL.top + (random() - 0.5) * 0.06,
    -0.38 + index * 0.095,
  ]);
  trace(pen, lip, false);
  outline(pen, 0.1);
  trace(pen, lip, false);
  outline(pen, 0.04, '#d8f8ff');
  for (const at of [-0.5, -0.25, 0]) arrow(pen, at, at + 0.18, MARK.danger);
}

/** Where the two lamps fell, and where they point. */
const LAMPS = [
  [-0.36, 0.3, -0.55],
  [0.4, -0.3, 2.7],
] as const;

function beams(pen: Pen, strength: number) {
  const [far, half] = [1.05, 0.42];
  for (const [x, z, turn] of LAMPS) {
    pen.save();
    pen.translate(x, z);
    pen.rotate(turn);
    pen.globalAlpha = strength;
    const beam = pen.createRadialGradient(0, 0, 0.02, 0, 0, far);
    beam.addColorStop(0, '#fffdf0');
    beam.addColorStop(0.45, 'rgb(240 250 255 / 62%)');
    beam.addColorStop(1, 'rgb(240 250 255 / 0%)');
    pen.beginPath();
    pen.moveTo(0, 0);
    pen.arc(0, 0, far, -half, half);
    pen.fillStyle = beam;
    pen.fill();
    pen.restore();
  }
}

/** What is left of the lift: broken planks, a snapped rope, and two lamps that are still lit. */
function lift(pen: Pen, random: () => number) {
  beams(pen, 0.95);
  for (const [x, z, turn, long] of [
    [-0.02, -0.17, 0.5, 0.34],
    [0.13, 0.05, -0.28, 0.4],
    [-0.16, 0.1, 1.15, 0.27],
    [0.24, 0.33, 0.12, 0.2],
  ]) {
    pen.save();
    pen.translate(x, z);
    pen.rotate(turn);
    // Sawn at one end, torn at the other.
    const plank: Spot[] = [
      [-long, -0.062],
      [long - 0.05, -0.062],
      [long + 0.03, -0.03],
      [long - 0.06, 0.0],
      [long + 0.01, 0.03],
      [long - 0.04, 0.062],
      [-long, 0.062],
    ];
    trace(pen, plank);
    pen.save();
    pen.translate(0.02, 0.03);
    trace(pen, plank);
    pen.fillStyle = 'rgb(4 16 24 / 45%)';
    pen.fill();
    pen.restore();
    trace(pen, plank);
    pen.fillStyle = PAINT.lift;
    pen.fill();
    outline(pen, 0.03);
    for (const aside of [-0.02, 0.022]) {
      trace(
        pen,
        [
          [-long + 0.06, aside],
          [long * (0.2 + random() * 0.4), aside + (random() - 0.5) * 0.02],
        ],
        false,
      );
      outline(pen, 0.012, 'rgb(70 40 12 / 75%)');
    }
    disc(pen, -long + 0.05, 0, 0.016, INK.line);
    pen.restore();
  }
  for (const [width, color] of [
    [0.085, INK.line],
    [0.045, PAINT.rope],
  ] as const) {
    pen.beginPath();
    pen.moveTo(-0.46, -0.28);
    pen.bezierCurveTo(-0.3, -0.5, -0.14, -0.18, -0.28, -0.14);
    pen.bezierCurveTo(-0.44, -0.08, -0.34, -0.42, -0.04, -0.42);
    outline(pen, width, color);
  }
  for (const spread of [-0.05, 0, 0.05]) {
    trace(
      pen,
      [
        [-0.04, -0.42],
        [0.05, -0.42 + spread],
      ],
      false,
    );
    outline(pen, 0.018, PAINT.rope);
  }
  // The light falls on the wood too.
  beams(pen, 0.22);
  for (const [x, z] of LAMPS) {
    disc(pen, x, z, 0.085, INK.line);
    disc(pen, x, z, 0.055, PAINT.lamp);
  }
}

/** A fern that hangs over the way out, dark against the day: an arched stem, and its leaves. */
function fern(pen: Pen, x: number, z: number, turn: number, long: number, bend: number) {
  pen.save();
  pen.translate(x, z);
  pen.rotate(turn);
  const at = (part: number): Spot => [part * long, bend * long * part ** 2];
  trace(
    pen,
    Array.from({ length: 11 }, (_, index) => at(index / 10)),
    false,
  );
  outline(pen, 0.018, '#1d4426');
  for (let leaf = 2; leaf < 17; leaf += 1) {
    const part = leaf / 17;
    const [ax, az] = at(part);
    const size = long * 0.24 * (1 - part) ** 0.6 * Math.min(1, part * 4);
    for (const way of [-1, 1]) {
      pen.beginPath();
      pen.moveTo(ax, az);
      pen.quadraticCurveTo(
        ax + size * 0.5,
        az + way * size * 0.5,
        ax + size * 0.55,
        az + way * size,
      );
      outline(pen, 0.014, '#1d4426');
    }
  }
  pen.restore();
}

/** The day, through a hole in the rock: pale gold in the middle, green where the ferns grow. */
function skylight(pen: Pen, random: () => number) {
  const halo = pen.createRadialGradient(0, 0, 0.2, 0, 0, 0.95);
  halo.addColorStop(0, 'rgb(250 232 120 / 85%)');
  halo.addColorStop(1, 'rgb(216 210 84 / 0%)');
  pen.fillStyle = halo;
  pen.fillRect(-0.95, -0.95, 1.9, 1.9);
  for (const [size, color] of [
    [0.52, '#b9bf45'],
    [0.42, '#e2d456'],
    [0.31, '#f8ea92'],
    [0.19, '#fffde0'],
  ] as const) {
    trace(pen, ragged(size, 0.9, 0.05, random));
    pen.fillStyle = color;
    pen.fill();
    if (size > 0.5) outline(pen, 0.05);
  }
  // In two tufts, so that the way out stays open.
  for (const side of [2.5, 5.7]) {
    for (const aside of [-1, 0, 1]) {
      const angle = side + aside * 0.42;
      const [x, z] = [Math.cos(angle) * 0.57, Math.sin(angle) * 0.52];
      fern(pen, x, z, angle + Math.PI - aside * 0.5, 0.36 + random() * 0.08, aside * 0.3 || 0.22);
    }
  }
}

function feature(
  pen: Pen,
  { feature: kind, breaks, slope, openings }: Print,
  random: () => number,
) {
  pen.save();
  if (slope !== null) pen.rotate(angleOf(slope));
  switch (kind) {
    case 'lift':
      lift(pen, random);
      break;
    case 'basin':
      basin(pen, random);
      break;
    case 'spores':
      cloud(pen, 0.2, -0.27, 0.27);
      cloud(pen, -0.25, -0.04, 0.33);
      cloud(pen, 0.2, 0.26, 0.3);
      break;
    case 'fault':
      fault(pen, breaks ?? [], random);
      break;
    case 'den':
      den(pen);
      break;
    case 'ledge':
      ledge(pen, random);
      break;
    case 'slide':
      slide(pen, random);
      break;
    case 'rough':
      // From the back to the front: each one hides a part of those behind it.
      for (const [x, z, size] of [
        [0.1, -0.2, 0.24],
        [-0.33, -0.1, 0.3],
        [0.4, 0.02, 0.27],
        [0.06, 0.16, 0.36],
        [-0.42, 0.24, 0.2],
        [0.36, 0.38, 0.24],
        [-0.14, 0.46, 0.25],
      ])
        stalagmite(pen, x, z, size, random);
      break;
    case 'skylight':
      skylight(pen, random);
      break;
    case 'squeeze':
      // Two arrows that press on the passage.
      pen.rotate(angleOf((SIDES.find((dir) => isOpen(openings, dir)) ?? 0) + 1));
      for (const side of [-1, 1]) {
        pen.save();
        pen.scale(side, 1);
        pen.translate(-0.62, 0);
        arrow(pen, 0, 0.3, INK.pale);
        pen.restore();
      }
      break;
    default:
      for (let pebble = 0; pebble < 7; pebble += 1) {
        const [angle, far] = [random() * Math.PI * 2, 0.16 + random() * 0.32];
        disc(
          pen,
          Math.cos(angle) * far,
          Math.sin(angle) * far,
          0.018 + random() * 0.022,
          '#3d7f93',
        );
      }
  }
  pen.restore();
}

/** Whether a point is on the ground that `shape` covers. */
function covers(shape: readonly Spot[], [x, z]: Spot) {
  let inside = false;
  shape.forEach(([ax, az], index) => {
    const [bx, bz] = shape[(index + 1) % shape.length];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  });
  return inside;
}

/** The rock crumbles along the walls: gravel, all around the ground and never across a passage. */
function gravel(pen: Pen, floor: readonly Spot[][], random: () => number) {
  for (const shape of floor) {
    shape.forEach((from, index) => {
      const to = shape[(index + 1) % shape.length];
      const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 0.022);
      for (let step = 0; step < steps; step += 1) {
        const part = step / steps;
        const spot: Spot = [
          from[0] + (to[0] - from[0]) * part + (random() - 0.5) * 0.075,
          from[1] + (to[1] - from[1]) * part + (random() - 0.5) * 0.075,
        ];
        const mouth = Math.max(Math.abs(spot[0]), Math.abs(spot[1])) > 0.95;
        if (mouth && Math.min(Math.abs(spot[0]), Math.abs(spot[1])) < EDGE - 0.04) continue;
        if (floor.some((other) => other !== shape && covers(other, spot))) continue;
        disc(pen, ...spot, 0.01 + random() * 0.03, random() > 0.35 ? INK.line : INK.pebble, 0.8);
      }
    });
  }
}

/** What lives on the rock, and lights it: a handful of blue sparks in a corner. */
function glow(pen: Pen, x: number, z: number, random: () => number) {
  const halo = pen.createRadialGradient(x, z, 0, x, z, 0.34);
  halo.addColorStop(0, 'rgb(96 214 255 / 62%)');
  halo.addColorStop(0.35, 'rgb(58 160 220 / 26%)');
  halo.addColorStop(1, 'rgb(40 130 200 / 0%)');
  pen.fillStyle = halo;
  pen.fillRect(x - 0.34, z - 0.34, 0.68, 0.68);
  for (let spark = 0; spark < 17; spark += 1) {
    const [angle, far] = [random() * Math.PI * 2, random() ** 0.8 * 0.15];
    const color = random() > 0.4 ? '#c9f6ff' : '#5ecbff';
    disc(
      pen,
      x + Math.cos(angle) * far,
      z + Math.sin(angle) * far,
      0.008 + random() * 0.016,
      color,
    );
  }
}

/** Prints a tile on a square of `size` pixels. */
export function printRoom(pen: Pen, print: Print, seed: number, size: number) {
  const random = randomFrom(seed + 1);
  pen.save();
  pen.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
  pen.lineJoin = 'round';
  pen.lineCap = 'round';
  const rock = pen.createRadialGradient(0, 0, 0.3, 0, 0, 1.4);
  rock.addColorStop(0, '#1a4258');
  rock.addColorStop(0.55, INK.rock);
  rock.addColorStop(1, INK.deep);
  pen.fillStyle = rock;
  pen.fillRect(-1, -1, 2, 2);
  // Dry strokes of a brush, along the grain of the rock.
  const grain = random() * Math.PI;
  for (let stroke = 0; stroke < 190; stroke += 1) {
    const [x, z, long] = [random() * 2 - 1, random() * 2 - 1, 0.04 + random() * 0.16];
    const angle = grain + (random() - 0.5) * 0.9;
    const [dx, dz] = [Math.cos(angle) * long, Math.sin(angle) * long];
    trace(
      pen,
      [
        [x - dx, z - dz],
        [x + dx, z + dz],
      ],
      false,
    );
    const light = random() > 0.45;
    outline(pen, 0.008 + random() * 0.03, light ? 'rgb(110 190 225 / 9%)' : 'rgb(2 8 14 / 30%)');
  }
  // Out of reach of the passages, and of the faces of a fault.
  for (const [x, z] of [
    [-0.74, -0.74],
    [0.74, -0.72],
    [-0.72, 0.74],
  ] as const) {
    if (random() > 0.3) glow(pen, x + (random() - 0.5) * 0.14, z + (random() - 0.5) * 0.14, random);
  }

  const floor = floorOf(print, seed);
  const [middle, ends] = GROUND[print.feature];
  // The ground gives its light to the walls.
  for (const width of [0.52, 0.38, 0.26]) {
    for (const shape of floor) {
      trace(pen, shape);
      pen.globalAlpha = 0.09;
      outline(pen, width, ends);
      pen.globalAlpha = 1;
    }
  }
  for (const shape of floor) {
    trace(pen, shape);
    outline(pen, 0.1, INK.line);
  }
  const ground = pen.createRadialGradient(0, 0, 0.05, 0, 0, 1.08);
  ground.addColorStop(0, middle);
  ground.addColorStop(1, ends);
  for (const shape of floor) {
    trace(pen, shape);
    pen.fillStyle = ground;
    pen.fill();
  }
  pen.save();
  // A wall or a slope goes from one side of the cave to the other, and no further.
  if (print.slope !== null) {
    pen.beginPath();
    for (const [[x, z], ...others] of floor) {
      pen.moveTo(x, z);
      for (const spot of others) pen.lineTo(...spot);
      pen.closePath();
    }
    pen.clip();
  }
  feature(pen, print, random);
  pen.restore();
  gravel(pen, floor, random);
  pen.restore();
}

/**
 * The ground of a slip, a small tile across the border of two rooms: rock, with a strip of passage
 * from west to east as wide as those it joins. It goes from -1 to 1 both ways.
 */
function slip(pen: Pen, size: number, rough: number, random: () => number) {
  pen.setTransform(size / 2, 0, 0, size / 2, size / 2, size / 2);
  pen.lineJoin = 'round';
  pen.lineCap = 'round';
  pen.fillStyle = '#123247';
  pen.fillRect(-1, -1, 2, 2);
  const edge = (way: number): Spot[] =>
    Array.from({ length: 13 }, (_, index) => {
      const x = (index / 6 - 1) * 1.04;
      const wide = 0.72 + Math.sin(index * 1.9 + way) * rough + (random() - 0.5) * 0.06;
      return [x, way * Math.min(wide, 0.9)];
    });
  const floor = [...edge(-1), ...edge(1).reverse()];
  trace(pen, floor);
  outline(pen, 0.15);
  pen.fillStyle = '#7fd0d6';
  pen.fill();
  return floor;
}

/** The edge of the small tile, lighter than the one it covers. */
function rim(pen: Pen) {
  pen.beginPath();
  pen.roundRect(-0.98, -0.98, 1.96, 1.96, 0.1);
  outline(pen, 0.05, '#5b9fbe');
}

/** How far a slip comes on each of the two tiles it links, in the measures of a tile. */
const REACH = SLIP_HALF / APOTHEM;

/** A rope hangs down the wall of a ledge, or a slide: its anchor is in the east, on the top. */
export function printRope(pen: Pen, size: number, on: Feature) {
  const random = randomFrom(5);
  pen.save();
  const floor = slip(pen, size, 0.03, random);
  // The wall is the one of the tile under it, in the same place and at the same size.
  pen.save();
  trace(pen, floor);
  pen.clip();
  pen.scale(1 / REACH, 1 / REACH);
  pen.translate(-1, 0);
  if (on === 'slide') {
    pen.rotate(Math.PI);
    slide(pen, random);
  } else ledge(pen, random);
  pen.restore();
  const top = (WALL.top - 1) / REACH;
  const rope = () => {
    pen.beginPath();
    pen.moveTo(0.6, -0.04);
    pen.quadraticCurveTo(0.2, -0.16, top, -0.02);
    pen.bezierCurveTo(top - 0.25, 0.08, -0.68, -0.06, -0.86, 0.06);
  };
  rope();
  outline(pen, 0.2);
  rope();
  outline(pen, 0.12, PAINT.rope);
  rope();
  pen.setLineDash([0.015, 0.09]);
  outline(pen, 0.09, '#8a6a33');
  pen.setLineDash([]);
  // Knots to hold on to, and the anchor.
  for (const [x, z] of [
    [top - 0.16, 0.02],
    [top - 0.4, 0],
    [-0.86, 0.06],
  ]) {
    disc(pen, x, z, 0.125, INK.line);
    disc(pen, x, z, 0.082, PAINT.rope);
  }
  disc(pen, 0.62, -0.04, 0.19, INK.line);
  disc(pen, 0.62, -0.04, 0.135, '#e4eef2');
  disc(pen, 0.62, -0.04, 0.055, INK.line);
  rim(pen);
  pen.restore();
}

/** A charge has opened the wall: a ragged hole through it, cracks all around, stones on the ground. */
export function printHole(pen: Pen, size: number) {
  const random = randomFrom(9);
  pen.save();
  const floor = slip(pen, size, 0.03, random);
  // The wall that was there, on each side of the hole.
  const broken: Spot[] = Array.from({ length: 20 }, (_, index) => {
    const angle = (index / 20) * Math.PI * 2;
    const far = 0.52 * (index % 2 ? 1.14 : 0.9) * (0.92 + random() * 0.16);
    return [Math.cos(angle) * far * 0.9, Math.sin(angle) * far];
  });
  pen.save();
  trace(pen, floor);
  pen.clip();
  pen.fillStyle = '#123247';
  pen.fillRect(-0.34, -1, 0.68, 2);
  pen.restore();
  for (let crack = 0; crack < 14; crack += 1) {
    const angle = (crack / 14) * Math.PI * 2 + random() * 0.3;
    const line = [0.5, 0.72, 0.95].map((far): Spot => {
      const turn = angle + (random() - 0.5) * 0.35;
      return [Math.cos(turn) * far, Math.sin(turn) * far];
    });
    if (Math.abs(line[2][0]) > 0.62) continue;
    trace(pen, line, false);
    outline(pen, 0.055, '#02070b');
  }
  trace(pen, broken);
  outline(pen, 0.2, '#02070b');
  outline(pen, 0.1, PAINT.blast);
  pen.fillStyle = '#c4f3f5';
  pen.fill();
  for (let stone = 0; stone < 9; stone += 1) {
    const [x, z, far] = [random() * 1.7 - 0.85, random() * 1.1 - 0.55, 0.05 + random() * 0.08];
    trace(
      pen,
      Array.from({ length: 6 }, (_, corner): Spot => {
        const angle = (corner / 6) * Math.PI * 2 + random() * 0.6;
        return [x + Math.cos(angle) * far, z + Math.sin(angle) * far * 0.8];
      }),
    );
    pen.fillStyle = '#3c6579';
    pen.fill();
    outline(pen, 0.04);
  }
  rim(pen);
  pen.restore();
}

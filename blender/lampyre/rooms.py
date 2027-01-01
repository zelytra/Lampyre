"""The rooms of the cave, as pieces the web app puts together.

A room is one ground, which its kind decides, four corners, and a wall or a gate on each side. Walls
and gates are made for the east, which is +x, and corners for the south-east: the scene turns them.
North is +y.
"""

import math
import os
import random

import bpy
import numpy as np
from mathutils import Vector

from . import flora
from .kit import TAU, Part, ball, box, chunk, linear, loft, mix, ring, smoothstep, tube
from .outfit import curve, lathe
from .paint import blend, rough as clouds, step
from .stone import BLUE, CYAN, DARK_ROCK, GREEN, PALE_ROCK, ROCK, VIOLET, Piece, broken, cells, grain, rgb, rocky

HALF = 1.1
EDGE = HALF * 0.99

STEEL = "#8b979e"
RUST = "#7a4a33"
PLANK = "#6f6558"
ROPE = "#e9e4d4"
# Darker than the ground, for the rooms to stand out from what holds them.
CLIFF = "#10263b"
CREST = "#28506f"

# Where the den opens: `layout.ts` keeps the figures off it.
PIT = (-0.46, 0.46)
PIT_RADIUS = 0.42
# How high the ground is across a ledge and a slide, from the side one comes in by. Figures walk on
# the same numbers in `layout.ts`.
LEDGE = ((-1.1, 0), (-1.0, 0), (-0.82, -0.12), (0.08, -0.12), (0.14, 0.78), (0.46, 0.78), (1.04, 0), (1.1, 0))
SLIDE = ((-1.1, 0), (-1.04, 0), (-0.7, 0.5), (-0.56, 0.5), (0.36, -0.14), (0.82, -0.14), (1.0, 0), (1.1, 0))
# The bottom of a squeeze from one end to the other, how far north it swerves, and how high the rock
# stands on each side: also in `layout.ts`, where south comes first.
SEAM = ((-1.1, 0), (-1.0, 0), (-0.5, -0.11), (0, 0.05), (0.5, -0.1), (1.0, 0), (1.1, 0))
NORTH, SOUTH = 0.8, 0.42


# --- what stands around a room


def _crest(y):
    """How high the rock stands between two rooms: the same from either side, for them to meet."""
    teeth = sum(size * np.abs((np.abs(y) * often + shift) % 1 - 0.5) for size, often, shift in ((0.17, 2.3, 0.1), (0.1, 5.1, 0.4)))
    return 0.55 + teeth + 0.1 * step(0.45, 1.0, np.abs(y))


def _wall(name, seed, growth):
    """A cliff in layers, over the top of which the next room is."""
    piece, rough = Piece(name), random.Random(seed)
    along = np.linspace(-1.02, 1.02, 27)
    rows = []
    # From its foot to its crest, then down its back, which shows where nothing has been explored.
    for x, t in ((0.79, -0.1), (0.815, 0.07), (0.845, 0.2), (0.87, 0.33), (0.9, 0.47), (0.92, 0.6), (0.95, 0.74), (0.985, 0.87), (1.035, 0.97)):
        rows.append(np.stack([np.full_like(along, x), along, _crest(along) * t], axis=1))
    points = np.concatenate(rows)
    out = broken(points, seed, 0.25, 0.08)
    high = np.clip(points[:, 2] / 0.6, 0, 1)
    points[:, 0] -= out
    points[:, 1] += 0.35 * out * np.sin(points[:, 2] * 9)
    points[:, 2] += high * 0.09 * clouds(points, 4.2, seed + 3, 2)
    back = []
    for x, t in ((1.1, 1.0), (1.15, 0.72), (1.16, 0.3), (1.13, -0.15), (1.09, -0.55)):
        back.append(np.stack([np.full_like(along, x), along, _crest(along) * t], axis=1))
    behind = np.concatenate(back[1:])
    behind[:, 0] += 0.6 * np.minimum(broken(behind, seed + 11, 0.25, 0.08), 0.05)
    rows = np.concatenate([points, back[0], behind]).reshape(-1, len(along), 3)
    color, mould = rocky(seed, CLIFF, CREST, lush=0.5 if growth else 0.2)
    piece.sheet(rows[:, ::-1], color, mould)
    # What came off it lies at its foot.
    _stones(piece, rough, [(rough.uniform(0.72, 0.8), rough.uniform(-0.75, 0.75), rough.uniform(0.03, 0.075)) for _ in range(3)])
    growth and growth(piece, rough)
    return piece


def _fungi(piece, rough):
    flora.cluster(piece, rough, (0.76, 0.3, 0.0), CYAN, 4, 0.22, 0.09)


def _shelves(piece, rough):
    flora.brackets(piece, rough, (0.86, -0.25, 0.18), (-1, 0), CYAN, 4, 0.1)


def _quartz(piece, rough):
    flora.crystals(piece, rough, (0.8, 0.1, 0.0), (-1, 0), "#7cc4ff", 6, 0.26)


def _gate(name, seed):
    """A way through: rocks on both sides, and a floor worn by the water between them."""
    piece, rough = Piece(name), random.Random(seed)
    for side in (-1, 1):
        colors = rocky(seed + side, CLIFF, CREST, lush=0.15)

        def aside(points, side=side):
            points[:, 1] = side * np.maximum(points[:, 1] * side, 0.4)
            points[:, 0] = np.minimum(points[:, 0], 1.16)
            return points

        for x, y, z, size in ((1.0, 0.86, 0.14, 0.24), (1.0, 0.8, 0.36, 0.17), (0.98, 0.6, 0.07, 0.17), (0.85, 0.72, 0.04, 0.12), (1.04, 0.66, 0.24, 0.12)):
            big = size * rough.uniform(0.9, 1.12)
            piece.crag(rough, (x, y * side, z), (big * 0.9, big, big * 0.95), colors, within=aside)
    return piece


def _corner(name, seed):
    """A pillar where four rooms meet, which carries what there is of a roof."""
    piece, rough = Piece(name), random.Random(seed)
    colors = rocky(seed, CLIFF, CREST, lush=0.2)
    hold = lambda points: np.stack([np.minimum(points[:, 0], 1.2), np.maximum(points[:, 1], -1.2), points[:, 2]], axis=1)  # noqa: E731
    for x, y, z, size in ((0.98, 0.98, 0.12, 0.27), (1.0, 0.96, 0.4, 0.23), (0.97, 1.0, 0.68, 0.18), (1.03, 1.02, 0.86, 0.12), (0.78, 0.94, 0.08, 0.17), (0.94, 0.77, 0.06, 0.16), (0.82, 0.9, 0.26, 0.13)):
        big = size * rough.uniform(0.92, 1.1)
        piece.crag(rough, (x, -y, z), (big, big, big * 0.95), colors, within=hold)
    return piece


# --- the grounds


def _worn(x, y, seed):
    """The height of bare rock that water and boots have worn. Never above zero."""
    p = np.stack([np.broadcast_to(x, np.broadcast(x, y).shape).ravel(), np.broadcast_to(y, np.broadcast(x, y).shape).ravel(), np.zeros(np.broadcast(x, y).size)], axis=1)
    shape = np.broadcast(x, y).shape
    flat = -0.024 + 0.014 * clouds(p, 2.1, seed, 2) + 0.009 * clouds(p, 7.5, seed + 1, 2)
    return np.minimum(flat, 0).reshape(shape).astype(np.float32)


def _noise(x, y, scale, seed, octaves=2):
    shape = np.broadcast(x, y).shape
    p = np.stack([np.broadcast_to(x, shape).ravel(), np.broadcast_to(y, shape).ravel(), np.zeros(int(np.prod(shape)))], axis=1)
    return clouds(p, scale, seed, octaves).reshape(shape)


def _along(line, x):
    """The height of a broken line at `x`."""
    return np.interp(x, [at for at, _ in line], [high for _, high in line]).astype(np.float32)


def _quads(rows, columns):
    """The faces of a grid of points, seen from above when columns go east and rows north."""
    corner = (np.arange(rows - 1)[:, None] * columns + np.arange(columns - 1)).ravel()
    return np.stack([corner, corner + 1, corner + columns + 1, corner + columns], axis=1)


def _field(piece, height, color, mould, most, steps=72, sharp=38, often=6, columns=None, rows=None, warp=None):
    """The ground: a sheet of rock at `height(x, y)`, and the cliff under it, which the void shows.

    Where it stands upright it takes more `columns` or `rows`, and `warp` breaks its face. The cliff
    takes one point of the edge in `often`: ground that rises and falls needs more.
    """
    line = (np.arange(steps + 1) / steps * 2 - 1) * EDGE
    columns = line if columns is None else columns
    line = line if rows is None else rows
    x, y = np.meshgrid(columns, line)
    points = np.stack([x.ravel(), y.ravel(), height(x, y).ravel()], axis=1)
    piece.lay(warp(points) if warp else points, _quads(len(line), len(columns)), color, mould, sharp=sharp, most=most, rock=True)

    back, down = columns[::-1], line[::-1]
    rim = [(s, -EDGE) for s in columns[:-1:often]] + [(EDGE, s) for s in line[:-1:often]] + [(s, EDGE) for s in back[:-1:often]] + [(-EDGE, s) for s in down[:-1:often]]
    rim = np.array(rim)
    tall = height(rim[:, 0], rim[:, 1])
    if tall.max() > 0.2:
        _flank(piece, rim, tall)
        tall = np.where(tall > 0.02, 0, tall)
    loops = []
    for level, (drop, pull) in enumerate(((0.0, 1.0), (-0.1, 1.005), (-0.24, 0.985), (-0.4, 0.93), (-0.62, 0.8), (-0.95, 0.5))):
        shake = 1 + (0.05 * _noise(rim[:, 0] * 3, rim[:, 1] * 3 + level * 1.7, 2.2, 31, 2) if level > 1 else 0)
        base = tall if level == 0 else 0
        loops.append(np.stack([rim[:, 0] * pull * shake, rim[:, 1] * pull * shake, np.zeros(len(rim)) + base + drop], axis=1))
    skirt = loft([[Vector(p) for p in loop] for loop in reversed(loops)], False, False)
    below, creep = rocky(77, base=DARK_ROCK, top=ROCK, lush=0.7)
    piece.lay(skirt.points, skirt.faces, below, creep, sharp=30)


def _flank(piece, rim, tall):
    """The sides of ground that rises: rock in blocks and layers, as the walls of the cave."""
    rim, tall = np.concatenate([rim, rim[:1]]), np.maximum(np.concatenate([tall, tall[:1]]), 0)
    rows = np.concatenate([np.stack([rim[:, 0], rim[:, 1], tall * part], axis=1) for part in np.linspace(0, 1, 5)])
    part = np.repeat(np.linspace(0, 1, 5), len(rim))
    rows[:, :2] *= (1 - np.clip(0.03 + broken(rows, 71, 0.24, 0.08), 0, 0.08) * np.sin(part * math.pi))[:, None]
    faces = [face for face in _quads(5, len(rim)) if tall[face % len(rim)].max() > 0.02]
    color, mould = rocky(72, ROCK, PALE_ROCK, lush=0.2)
    piece.lay(rows, faces, color, mould, sharp=32, rock=True)


def _floor(seed, base=ROCK, top=PALE_ROCK, lush=0.35, mould=CYAN, more=None):
    """The colours of a floor: paler where one walks, in the middle and towards the ways out."""
    plain, spread = rocky(seed, base, top, floor=-0.5, mould=mould, lush=lush)
    high = rgb(top)

    def color(p, facing):
        tone = plain(p, facing)
        across = np.minimum(np.abs(p[:, 0]), np.abs(p[:, 1]))
        path = step(0.42, 0.1, across + 0.1 * clouds(p, 3, seed + 4, 2)) * step(-0.1, -0.04, p[:, 2])
        tone = blend(tone, high * 0.8, path * 0.3)
        return more(p, facing, tone) if more else tone

    def creep(p, facing):
        # It keeps to the edges: feet wear it away.
        out = np.maximum(np.abs(p[:, 0]), np.abs(p[:, 1]))
        return spread(p, facing) * step(0.3, 0.85, out + 0.25 * clouds(p, 4, seed + 6, 2))

    return color, creep


def _stones(piece, rough, spots, base=CLIFF, flat=0.7, count=12):
    for x, y, size in spots:
        part = chunk(rough, (size, size * rough.uniform(0.7, 1), size * flat), count)
        light = rough.uniform(0.75, 1.15)
        low, high = linear(base), linear(CREST)
        piece.add(part.moved((x, y, size * flat * 0.4), (0, 0, rough.uniform(0, 360))), lambda p, k=light, s=size: tuple(c * k for c in mix(low, high, smoothstep(0, s * 1.2, p.z) * 0.6)), sharp=24, rock=True)


def _quarters(rough, count, near, far, spread=17):
    """Spots towards the corners of a room: the ways out stay free."""
    spots = []
    for index in range(count):
        corner = math.radians(45 + 90 * (index % 4) + rough.uniform(-spread, spread))
        out = rough.uniform(near, far)
        spots.append((math.cos(corner) * out, math.sin(corner) * out))
    return spots


def _spire(piece, rough, x, y, height, base=ROCK, top=PALE_ROCK):
    """A stalagmite, built up drop after drop: wavy, and wet at the tip."""
    width = height * rough.uniform(0.17, 0.23)
    loops = []
    lean = (rough.uniform(-0.04, 0.04), rough.uniform(-0.04, 0.04))
    for index in range(9):
        t = index / 8
        out = (1 - t) ** 0.75 * (1 + 0.14 * math.sin(t * 17 + x * 9)) + 0.05 + 0.5 * max(0, 0.12 - t)
        loops.append(ring((x + lean[0] * t, y + lean[1] * t, height * t - 0.02), width * out, width * out, 8, lambda a: 1 + 0.1 * math.sin(a * 3 + y * 7)))
    piece.add(loft(loops, False, True), lambda p: mix(linear(base), linear(top), smoothstep(0, height, p.z)), sharp=60, rock=True)


def _gallery(piece, rough):
    _field(piece, lambda x, y: _worn(x, y, 1), *_floor(1, lush=0.15), 760)
    _stones(piece, rough, [(x, y, rough.uniform(0.03, 0.08)) for x, y in _quarters(rough, 5, 0.85, 1.02)])


def _bolt(piece, at, way, color=STEEL):
    """A plate bolted in the rock, and its ring."""
    way = Vector(way).normalized()
    turn = [math.degrees(a) for a in Vector((0, 0, 1)).rotation_difference(way).to_euler()]
    piece.add(lathe([(0.03, 0.0), (0.03, 0.008), (0.014, 0.01), (0.014, 0.02), (0.0, 0.021)], 8).moved(at, turn), color, sharp=30)
    loop = [Vector(at) + way * 0.022 + Vector((math.cos(i / 8 * TAU) * 0.024, math.sin(i / 8 * TAU) * 0.01, math.sin(i / 8 * TAU) * 0.024 - 0.012)) for i in range(9)]
    piece.add(tube(loop, 0.005, 4, False), "#c9d2d6", sharp=90)


def _cord(piece, path, thick, color=ROPE, fleck="#ff7a2e", sway=0, sides=5, glow=0.0):
    """A caving rope, its flecks as long as its weave."""
    low, high = linear(color), linear(fleck)
    points = [Vector(p) for p in path]
    rows = tube(points, thick, sides)
    count = len(points)

    def tone(p):
        nearest = min(range(count), key=lambda i: (points[i] - p).length)
        return high if nearest % 3 == 0 else low

    piece.add(rows, tone, sway=sway, sharp=90, glow=glow)


def _lift(piece, rough):
    """The bottom of the shaft: the cage that fell, its gantry, and what is left of the cable."""
    _field(piece, lambda x, y: _worn(x, y, 2) - 0.02 * step(0.78, 0.7, np.maximum(np.abs(x), np.abs(y))), *_floor(2, lush=0.1), 560)
    side = 0.66
    # A deck of chequered steel in a frame, buckled by the fall.
    for column in range(3):
        for row in range(3):
            x, y = (column - 1) * 0.43, (row - 1) * 0.43
            plate = box(0.42, 0.42, 0.016).moved((x, y, -0.004 + rough.uniform(-0.006, 0.004)), (rough.uniform(-1.4, 1.4), rough.uniform(-1.4, 1.4), 0))
            light = rough.uniform(0.75, 1.1)
            piece.add(plate, lambda p, k=light: tuple(c * k for c in mix(linear("#5c6970"), linear(RUST), 0.45 * (math.sin(p.x * 9 + p.y * 5) > 0.55))), sharp=20)
    for k in (-1, 1):
        piece.add(box(side * 2 + 0.06, 0.045, 0.05).moved((0, side * k, 0.0), (0, 0, rough.uniform(-1, 1))), "#e0a326", sharp=20)
        piece.add(box(0.045, side * 2 + 0.06, 0.05).moved((side * k, 0, 0.0), (0, 0, rough.uniform(-1, 1))), "#e0a326", sharp=20)
    # Two bent uprights at the back, and the beam that held the wheel.
    for k in (-1, 1):
        post = curve([(side * k, side, 0.0), (side * k * 0.99, side, 0.5), (side * k * (0.96 if k > 0 else 0.9), side + 0.02, 1.0), (side * k * (0.97 if k > 0 else 0.86), side, 1.34)], 2)
        piece.add(tube(post, (0.03, 0.03), 4), lambda p: mix(linear("#e0a326"), linear(RUST), smoothstep(0.35, 0.0, p.z)), sharp=40)
        for z in (0.34, 0.72):
            piece.add(tube([(side * k, side, z), (side * k * 0.99, -0.1, z * 0.72), (side * k, -side * 0.55, 0.03)][: 2 if k > 0 else 3], 0.012, 5), "#8f7a3c", sharp=90)
    piece.add(box(1.34, 0.07, 0.085).moved((0.03, side, 1.37), (0, -2.2, 0)), lambda p: mix(linear("#e0a326"), linear("#16191b"), 1.0 if math.sin((p.x + p.z) * 34) > 0 else 0.0), sharp=20)
    wheel = Vector((0.06, side - 0.09, 1.34))
    rim = [wheel + Vector((math.cos(i / 18 * TAU) * 0.13, 0, math.sin(i / 18 * TAU) * 0.13)) for i in range(19)]
    piece.add(tube(rim, (0.02, 0.014), 5, False), STEEL, sharp=80)
    for spoke in range(3):
        a = spoke / 3 * math.pi
        arm = Vector((math.cos(a), 0, math.sin(a))) * 0.12
        piece.add(tube([wheel - arm, wheel + arm], 0.01, 4), STEEL)
    # The cable: a frayed end that hangs, the rest in heaps where it fell.
    hang = [(0.19, side - 0.09, 1.34), (0.2, side - 0.09, 1.14), (0.19, side - 0.1, 0.95), (0.21, side - 0.1, 0.82)]
    loose = lambda p: smoothstep(1.34, 0.75, p.z) * 0.7  # noqa: E731
    piece.add(tube(hang, 0.014, 5), "#8d979c", sway=loose, sharp=80)
    for strand in range(6):
        a = strand / 6 * TAU
        end = (0.21 + math.cos(a) * 0.055, side - 0.1 + math.sin(a) * 0.05, 0.72 + rough.uniform(-0.02, 0.02))
        piece.add(tube([hang[-1], end], [0.005, 0.0015], 3), "#c3ccd0", sway=0.75)
    coil = []
    for index in range(44):
        a = index / 13 * TAU
        out = 0.13 + 0.025 * math.sin(index * 0.9) - index * 0.0008
        coil.append((0.5 + math.cos(a) * out * 1.1, -0.5 + math.sin(a) * out * 0.85, 0.028 + index * 0.0016))
    coil += [(0.34, -0.5, 0.05), (0.16, -0.58, 0.028), (-0.1, -0.52, 0.026), (-0.3, -0.58, 0.026)]
    piece.add(tube(coil, 0.014, 4), "#717c82", sharp=80)
    # The work lamp on the beam still holds: everyone comes back to it.
    lamp = Vector((-0.34, side - 0.05, 1.22))
    piece.add(box(0.2, 0.05, 0.09).moved(lamp, (-28, 0, 0)), "#23292d", sharp=20)
    piece.add(box(0.175, 0.004, 0.068).moved(lamp + Vector((0, -0.026, -0.012)), (-28, 0, 0)), "#ffe3b0", glow=1.0, sharp=20)
    piece.lamp(lamp + Vector((0, -0.1, -0.1)), "#ffcf8a", 3.0)
    _stones(piece, rough, [(x, y, rough.uniform(0.04, 0.09)) for x, y in _quarters(rough, 6, 1.02, 1.16)])


POOL = 0.72


def _basin(piece, rough):
    def height(x, y):
        out = np.hypot(x, y) * (1 + 0.09 * _noise(x, y, 2.0, 3))
        # Rims of calcite, one inside the other, as still water builds them.
        rim = 0.03 * np.exp(-(((out - POOL - 0.03) / 0.035) ** 2))
        return _worn(x, y, 3) + rim - 0.17 * step(POOL, POOL - 0.16, out) - 0.03 * step(POOL - 0.25, POOL - 0.3, out)

    def wet(p, _, tone):
        out = np.hypot(p[:, 0], p[:, 1])
        tone = blend(tone, rgb("#9fc6c9"), np.exp(-(((out - POOL - 0.02) / 0.05) ** 2)) * 0.7)
        return blend(tone, rgb("#0f6f7c"), step(-0.05, -0.14, p[:, 2]) * 0.8)

    _field(piece, height, *_floor(3, "#1f5670", "#70b4c6", 0.25, more=wet), 1050)
    for x, y in _quarters(rough, 5, 0.98, 1.1):
        _spire(piece, rough, x, y, rough.uniform(0.16, 0.42), "#54707d", "#b5d2d4")
    for index in range(5):
        # They live under the water too.
        a, out = index * 2.4, rough.uniform(0.1, 0.5)
        flora.buttons(piece, rough, [(math.cos(a) * out, math.sin(a) * out, -0.185)], CYAN, 0.022)
    for at in ((-0.02, -0.05, -0.1), (0.3, 0.25, -0.1), (-0.3, 0.2, -0.1)):
        piece.lamp(at, CYAN, 1.2)


def _spores(piece, rough):
    def height(x, y):
        return np.minimum(_worn(x, y, 4) + 0.014 * _noise(x, y, 4.0, 4), 0.012)

    _field(piece, height, *_floor(4, "#2f3a72", "#6f78c0", 0.6, VIOLET), 760)
    spots = _quarters(rough, 4, 0.96, 1.06, 6) + _quarters(rough, 5, 0.8, 0.96, 9)
    for index, (x, y) in enumerate(spots):
        tall = (0.56, 0.36, 0.45, 0.3)[index % 4] * rough.uniform(0.8, 1.1)
        color = (VIOLET, "#8a7bff")[index % 2]
        if index < 4:
            flora.cluster(piece, rough, (x, y, 0), color, 4, tall, 0.11)
        else:
            flora.mushroom(piece, rough, (x, y, 0), tall * 0.7, color, bell=rough.uniform(0.6, 1.1))
    flora.buttons(piece, rough, [(x, y, 0.0) for x, y in flora.ring_of(rough, 9, 0.45, 0.8)], VIOLET, 0.014)


def _fault(piece, rough):
    """Plates that have come apart. They hold until the die says otherwise."""

    def plates(x, y):
        bent = (x + 0.05 * _noise(x, y, 3.0, 5), y + 0.05 * _noise(x, y, 3.0, 6))
        return cells(bent[0], bent[1], np.zeros_like(x), 17, 11, (-1.1, -1.1, 0), (1.1, 1.1, 0.001))

    def height(x, y):
        own, edge = plates(x, y)
        tilt = own * 0.05 * (x * np.cos(own * 9) + y * np.sin(own * 9))
        return np.minimum(-0.012 + own * 0.012 + tilt, 0.012) + _worn(x, y, 5) * 0.4 - 0.13 * (1 - step(0.02, 0.075, edge))

    def deep(p, _, tone):
        return blend(tone, rgb("#05070b"), step(-0.055, -0.11, p[:, 2]))

    _field(piece, height, *_floor(5, "#2c4560", "#6f97b4", 0.22, BLUE, deep), 1500, steps=84, sharp=28)
    _stones(piece, rough, [(x, y, rough.uniform(0.05, 0.12)) for x, y in _quarters(rough, 9, 0.86, 1.06)], CLIFF, 0.85)
    # Steel props, as rescue teams set: one has already given way.
    for x, y, top in ((-0.84, 0.72, (-0.8, 0.76, 0.98)), (0.84, 0.74, (0.66, 0.8, 0.8))):
        foot, head = Vector((x, y, -0.02)), Vector(top)
        middle = foot.lerp(head, 0.52)
        piece.add(tube([foot, middle], 0.032, 8), "#c8462c", sharp=60)
        piece.add(tube([middle, head], 0.022, 8), STEEL, sharp=60)
        piece.add(lathe([(0.042, -0.02), (0.042, 0.02)], 8).moved(middle), "#3d464c", sharp=30)
        for at in (foot, head):
            piece.add(box(0.11, 0.11, 0.014).moved(at, (0, rough.uniform(-7, 7), 20)), "#4a565e", sharp=20)


def _den(piece, rough):
    """Something lives here. It dug this hole, and it is not far."""

    def height(x, y):
        away = np.hypot(x - PIT[0], y - PIT[1]) * (1 + 0.13 * _noise(x, y, 3.0, 7))
        lip = 0.05 * np.exp(-(((away - PIT_RADIUS - 0.05) / 0.06) ** 2))
        return _worn(x, y, 7) + lip - 1.0 * step(PIT_RADIUS, PIT_RADIUS - 0.1, away)

    def slime(p, _, tone):
        away = np.hypot(p[:, 0] - PIT[0], p[:, 1] - PIT[1])
        tone = blend(tone, rgb("#5a2730"), step(0.95, 0.45, away + 0.15 * clouds(p, 4, 8, 2)) * 0.5)
        return blend(tone, rgb("#010203"), step(-0.05, -0.4, p[:, 2]))

    _field(piece, height, *_floor(7, "#1d2f47", "#4c6a8a", 0.18, BLUE, slime), 1250, steps=84)
    for index in range(11):
        # Fangs of rock lean over the hole.
        a = index / 11 * TAU + rough.uniform(-0.12, 0.12)
        foot = Vector((PIT[0] + math.cos(a) * (PIT_RADIUS + 0.05), PIT[1] + math.sin(a) * (PIT_RADIUS + 0.05), -0.04))
        long = rough.uniform(0.16, 0.36) * (0.55 if a > 4.0 or a < 0.9 else 1)
        lean = Vector((-math.cos(a), -math.sin(a), 0)) * long * 0.45
        path = curve([foot, foot + lean * 0.1 + Vector((0, 0, long * 0.55)), foot + lean + Vector((0, 0, long))], 2)
        piece.add(tube(path, [0.06, 0.052, 0.036, 0.018, 0.003][: len(path)], 6), lambda p, t=long: mix(linear("#2b313c"), linear("#8a93a3"), smoothstep(0, t, p.z)), sharp=50, rock=True)
    for x, y, turn in ((0.3, 0.62, 20), (0.5, 0.5, 75), (-0.62, -0.3, 130), (0.62, -0.62, 40), (-0.5, -0.62, 10), (0.42, 0.66, 110)):
        bone = tube([(-0.09, 0, 0), (-0.05, 0, 0.004), (0.05, 0, 0.004), (0.09, 0, 0)], [0.02, 0.0095, 0.0095, 0.02], 5)
        piece.add(bone.moved((x, y, 0.004), (0, rough.uniform(-6, 6), turn)), "#c9c6b4", sharp=70)
    # Its eggs give a light that no one likes.
    for x, y, size in ((-0.05, 0.78, 0.055), (0.03, 0.72, 0.042), (-0.02, 0.69, 0.035), (-0.84, 0.0, 0.05), (-0.8, -0.07, 0.036)):
        egg = ball((size, size, size * 1.35), 8, 6).moved((x, y, size * 0.9), (rough.uniform(-16, 16), rough.uniform(-16, 16), 0))
        piece.add(egg, lambda p, s=size: mix(linear("#4a1420"), linear("#ff5a4a"), smoothstep(0, s * 2, p.z)), glow=0.34, sharp=80)
        piece.lamp((x, y, size), "#ff4a3a", 0.6)
    _stones(piece, rough, [(x, y, rough.uniform(0.03, 0.08)) for x, y in _quarters(rough, 8, 0.9, 1.04) if x > 0 or y < 0], CLIFF)


def _squeeze(piece, rough):
    """A crevice: the rock has split from one end of the room to the other, as wide as a caver is thick."""

    def height(x, y):
        # `y` counts from the bottom of the crevice, which `warp` bends.
        half = 0.17 + 0.02 * _noise(x, np.sign(y), 3.2, 61)
        wall = step(half - 0.03, half + 0.035, np.abs(y))
        ends = step(1.0, 0.86, np.abs(x) + 0.07 * _noise(0 * x, y, 3.4, 62))
        top = np.where(y > 0, NORTH, SOUTH) * (1 + 0.12 * _noise(x, y, 2.6, 63)) + 0.05 * _noise(x, y, 7, 64)
        # Away from the edge it goes down in steps, towards the walls of the room.
        top -= 0.12 * step(0.5, 0.62, np.abs(y) + 0.08 * _noise(x, y, 3, 65))
        return _worn(x, y, 8) + wall * ends * top

    def warp(points):
        x, y, z = points.T
        side = np.where(y > 0, 1, -1)
        face = step(0.05, 0.16, z) * step(0.34, 0.2, np.abs(y))
        # It bulges over whoever goes through, and never closes on them.
        bulge = broken(np.stack([x, 0 * y + side, z], axis=1), 66, 0.26, 0.07)
        y = y - side * np.minimum(bulge, 0.05) * face
        points[:, 1] = y + _along(SEAM, x) * step(EDGE, 0.5, np.abs(y))
        return points

    floor, creep = _floor(8, "#1b3a52", "#4d86a6", 0.15)
    cliff, _ = rocky(67, CLIFF, CREST, lush=0.25)

    def color(p, facing):
        bands = 0.5 + 0.5 * np.sin(p[:, 2] * 34 + 3 * clouds(p, 2.0, 68, 2))
        rock = blend(cliff(p, facing), rgb("#6f9db4"), bands * 0.2)
        tone = blend(floor(p, facing), rock, step(0.02, 0.1, p[:, 2]))
        # Light does not get to the bottom of it.
        deep = step(0.45, 0.05, p[:, 2]) * step(0.26, 0.16, np.abs(p[:, 1] - _along(SEAM, p[:, 0]))) * step(1.0, 0.8, np.abs(p[:, 0]))
        return tone * (1 - 0.45 * deep)[:, None]

    wide, near = np.linspace(0.36, EDGE, 15), np.linspace(0.13, 0.3, 11)
    half = np.concatenate([near, wide])
    rows = np.concatenate([-half[::-1], [-0.06, 0, 0.06], half])
    _field(piece, height, color, creep, 2700, steps=78, sharp=32, often=3, rows=rows, warp=warp)
    for x, y, z, size in ((-0.55, 0.5, NORTH, 0.2), (0.3, 0.56, NORTH, 0.24), (0.68, 0.42, NORTH * 0.9, 0.13), (-0.25, -0.5, SOUTH, 0.16), (0.55, -0.56, SOUTH, 0.2), (-0.7, -0.52, SOUTH * 0.9, 0.12)):
        piece.crag(rough, (x, y, z), (size, size * 0.8, size * 0.6), rocky(69, CLIFF, CREST, lush=0.3))
    flora.brackets(piece, rough, (-0.62, 0.16, 0.42), (0.2, -1), CYAN, 3, 0.07)
    _stones(piece, rough, [(x, y, rough.uniform(0.03, 0.06)) for x, y in _quarters(rough, 6, 1.0, 1.1, 22)])


def _ledge(piece, rough):
    """A wall across the room, sheer and as tall as a caver: the way goes on up there."""
    (_, foot), (edge, top) = LEDGE[3], LEDGE[4]

    def up(z):
        return (z - foot) / (top - foot)

    def height(x, y):
        side = np.abs(y)
        # Blocks to go down by, at the back.
        behind = step(0.48, 0.6, x) * step(1.03, 0.9, x)
        stair = 0.05 * np.sin(x * 30 + 2.5 * _noise(x, y, 2.2, 21)) * behind + 0.05 * _noise(x, y, 6, 10) * behind
        sides = 0.2 * step(0.62, 1.0, side) * step(edge - 0.01, edge, x) * step(1.05, 0.75, x)
        chipped = 0.06 * step(0.0, 0.6, _noise(0 * x, y, 6.5, 16)) * step(edge + 0.07, edge, x) * step(edge - 0.01, edge, x)
        return _along(LEDGE, x) + 1.6 * _worn(x, y, 9) + stair + sides - chipped

    def warp(points):
        x, y, z = points.T
        face = step(0.0, 0.12, up(z)) * step(edge + 0.1, edge, x) * step(edge - 0.07, edge - 0.06, x)
        out = broken(np.stack([0 * x, y, z], axis=1), 27, 0.3, 0.085)
        # The line of the rope is clear of what stands out, and so are the neighbours.
        out = np.where(np.abs(y) < 0.12, np.minimum(out, 0.01), out) * step(EDGE, 0.95, np.abs(y))
        points[:, 0] = x - out * face
        return points

    floor, creep = _floor(9, "#234a68", "#5f98b8", 0.2)
    cliff, _ = rocky(29, CLIFF, CREST, lush=0.3)

    def color(p, facing):
        bands = 0.5 + 0.5 * np.sin(p[:, 2] * 40 + 2.5 * clouds(p, 2.2, 13, 2))
        wall = blend(cliff(p, facing), rgb("#6f9db4"), bands * 0.28)
        upright = step(0.8, 0.5, facing[:, 2]) * step(edge + 0.1, edge, p[:, 0]) * step(foot - 0.02, foot + 0.05, p[:, 2])
        return blend(floor(p, facing), wall, upright)

    line = (np.arange(81) / 80 * 2 - 1) * EDGE
    low = LEDGE[3][0]
    columns = np.concatenate([line[line < low - 0.01], np.linspace(low, edge, 15), line[line > edge + 0.01]])
    _field(piece, height, color, creep, 2600, steps=80, often=3, columns=columns, warp=warp)
    for x, y, size in ((-0.02, 0.62, 0.17), (0.0, -0.7, 0.2), (-0.02, -0.5, 0.08), (0.0, 0.42, 0.07)):
        piece.crag(rough, (x, y, foot + size * 0.3), (size, size, size * 0.9), rocky(30, CLIFF, CREST, lush=0.2))
    _stones(piece, rough, [(rough.uniform(-0.08, 0.02), rough.choice((-1, 1)) * rough.uniform(0.2, 0.6), rough.uniform(0.025, 0.05)) for _ in range(6)], CLIFF)
    flora.brackets(piece, rough, (0.05, 0.55, 0.28), (-1, 0), CYAN, 3, 0.06)


CHUTE = 0.4


def _gutter(x, y):
    """The ground of a slide, rounded where it goes down."""
    across = np.abs(y) + 0.05 * _noise(x, 0 * y, 2.4, 11)
    ground = _along(SLIDE, x)
    slope = step(-0.78, -0.62, x) * step(0.5, 0.3, x)
    rock = step(CHUTE, CHUTE + 0.14, across)
    stair = 0.05 * np.sin(x * 36 + 0.5 + 2 * _noise(x, y, 2.2, 22)) * step(-1.02, -0.94, x) * step(-0.68, -0.76, x)
    bank = (0.17 + 0.07 * _noise(x, y, 4.5, 12)) * rock * step(0.62, 0.2, x) * step(-1.05, -0.85, x)
    gutter = -0.05 * slope * step(CHUTE, 0.1, across)
    return ground + stair + bank + gutter + _worn(x, y, 11) * 1.5 * np.maximum(rock, 1 - slope)


def _slide(piece, rough):
    """A slope that the water has polished like glass. Whoever steps on it is at the bottom already."""
    _field(piece, _gutter, *_floor(11, "#1c4560", "#5a97b6", 0.2, BLUE), 1500, steps=88, often=3)

    # The gutter itself has no grain: it is a skin of wet calcite over the rock.
    def wet(p, _):
        flow = clouds(p * np.array([0.8, 9, 0.8]), 3.2, 12, 3)
        tone = blend(np.tile(rgb("#12465f"), (len(p), 1)), rgb("#2a7f9e"), step(-0.4, 0.6, flow))
        # Calcite builds up along its edges.
        return blend(tone, rgb("#8fc4d6"), step(CHUTE - 0.14, CHUTE, np.abs(p[:, 1]) + 0.03 * flow) * 0.5)

    _skin(piece, 0.014, wet, glow=0.05)
    for sign in (-1, 1):
        _stones(piece, rough, [(rough.uniform(-0.6, 0.3), sign * rough.uniform(0.5, 0.64), rough.uniform(0.05, 0.1)) for _ in range(5)], CLIFF)
    _stones(piece, rough, [(x, y, rough.uniform(0.03, 0.06)) for x, y in ((0.55, 0.72), (0.9, -0.66), (0.7, -0.74), (-0.95, 0.6))], CLIFF)


def _skin(piece, above, color, **known):
    """What lies on the gutter of a slide, from its edge to where it ends in the ground."""
    down, across = np.linspace(-0.74, 0.46, 30), np.linspace(-1, 1, 15)
    x, side = np.meshgrid(down, across)
    y = side * (CHUTE + 0.04 * _noise(x, side, 2.0, 15))
    sunk = 0.05 * step(0.8, 1.0, np.abs(side)) + 0.05 * step(0.36, 0.46, x)
    wave = 0.006 * np.sin(x * 30 + 2.2 * _noise(x, y, 3, 12))
    points = np.stack([x, y, _gutter(x, y) + above - sunk + wave], axis=-1).reshape(-1, 3)
    piece.lay(points, _quads(len(across), len(down)), color, sharp=80, **known)


def _stream():
    """The water that runs down a slide: the web app makes it flow."""
    piece = Piece("stream")
    _skin(piece, 0.024, CYAN)
    return piece


def _rough(piece, rough):
    """Fallen blocks with edges like blades."""
    _field(piece, lambda x, y: _worn(x, y, 13) * 1.4, *_floor(13, "#294862", "#6d96b4", 0.1), 620)
    low, high = linear("#566270"), linear("#c3ced4")
    for index, (x, y) in enumerate(_quarters(rough, 9, 0.84, 1.06, 11) + _quarters(rough, 9, 0.68, 0.9, 11)):
        size = rough.uniform(0.12, 0.2) if index < 9 else rough.uniform(0.05, 0.09)
        shard = chunk(rough, (size * 0.75, size * 0.55, size * rough.uniform(1.2, 2.0)), 11)
        light = rough.uniform(0.8, 1.15)
        piece.add(shard.moved((x, y, size * 0.55), (rough.uniform(-38, 38), rough.uniform(-38, 38), rough.uniform(0, 360))), lambda p, k=light: tuple(c * k for c in mix(low, high, smoothstep(0, 0.32, p.z))), sharp=14, rock=True)
    spots = [(rough.uniform(-0.9, 0.9), rough.uniform(-0.9, 0.9), rough.uniform(0.018, 0.04)) for _ in range(9)]
    _stones(piece, rough, spots, CLIFF, 1.0, 9)


def _fern(piece, rough, x, y, size, fronds):
    for index in range(fronds):
        long = size * rough.uniform(0.8, 1.25)
        rise = long * rough.uniform(0.62, 0.9)
        turn = math.radians(index / fronds * 360 + rough.uniform(-20, 20))
        ahead, aside = Vector((math.cos(turn), math.sin(turn), 0)), Vector((-math.sin(turn), math.cos(turn), 0))
        loops = []
        for level in range(7):
            t = level / 6
            wide = max(0.003, long * 0.1 * math.sin(math.pi * min(1, t * 0.86 + 0.14)) ** 0.8 * (0.6 if level % 2 else 1.15))
            at = Vector((x, y, -0.01)) + ahead * long * t + Vector((0, 0, rise * math.sin(t * 2.1)))
            loops.append([at - aside * wide + Vector((0, 0, wide * 0.45)), at - Vector((0, 0, 0.004)), at + aside * wide + Vector((0, 0, wide * 0.45)), at + Vector((0, 0, 0.006))])
        foot = Vector((x, y, 0))
        reach = lambda p, l=long, f=foot: min(1.0, (p - f).xy.length / l)  # noqa: E731
        light = rough.uniform(0.8, 1.2)
        piece.add(loft(loops, True, True), lambda p, k=light, r=reach: tuple(c * k for c in mix(linear("#0d3d4c"), linear("#4fb4b4"), r(p))), sway=lambda p, r=reach, s=size: r(p) ** 2 * min(1, s * 2.4), glow=0.05, sharp=30)


def _skylight(piece, rough):
    """The sky, at last, at the top of a shaft: everything here grows towards it."""

    def grass(p, _, tone):
        out = np.hypot(p[:, 0], p[:, 1])
        return blend(tone, rgb("#3f9a98"), step(-0.2, 0.5, clouds(p, 3.0, 14, 3)) * step(1.15, 0.3, out) * 0.8)

    _field(piece, lambda x, y: np.minimum(_worn(x, y, 14) + 0.016 * step(0.1, 0.6, _noise(x, y, 2.6, 14)), 0.01), *_floor(14, "#27566b", "#7fc0cc", 0.3, GREEN, grass), 760)
    for index, (x, y) in enumerate(_quarters(rough, 8, 0.72, 1.02)):
        _fern(piece, rough, x, y, rough.uniform(0.2, 0.3) if index < 4 else rough.uniform(0.1, 0.16), 9 if index < 4 else 7)
    _stones(piece, rough, [(x, y, rough.uniform(0.05, 0.11)) for x, y in _quarters(rough, 6, 0.86, 1.06)], CLIFF)
    for _ in range(6):
        a, out = rough.uniform(0, TAU), rough.uniform(0.3, 0.75)
        x, y = math.cos(a) * out, math.sin(a) * out
        piece.add(loft([ring((x, y, 0.03), 0.004, 0.004, 5), ring((x, y, 0.042), 0.02, 0.02, 5)], False, True), "#eef8e6", sway=0.1, sharp=20)
    # The rope that the rescue let down, from higher than one can see.
    loose = lambda p: smoothstep(5.5, 0.5, p.z) * 0.7  # noqa: E731
    path = [(0.012 * math.sin(i * 0.8), 0.06, 6.0 - i * 0.2) for i in range(30)]
    _cord(piece, path, 0.016, "#9a927e", "#b0562a", sway=loose)
    for z in (0.4, 0.85, 1.3, 1.75, 2.2):
        piece.add(ball((0.03, 0.03, 0.026), 7, 5).moved((0.004, 0.06, z)), "#8a8370", sway=loose, sharp=90)


GROUNDS = {
    "lift": _lift,
    "gallery": _gallery,
    "basin": _basin,
    "spores": _spores,
    "fault": _fault,
    "den": _den,
    "squeeze": _squeeze,
    "ledge": _ledge,
    "slide": _slide,
    "rough": _rough,
    "skylight": _skylight,
}


def _anchor(piece, knot, bolts):
    """Two bolts that share the weight, as cavers rig a rope, and the knot they hold."""
    for at in bolts:
        _bolt(piece, at, (0, 0, 1))
        _cord(piece, [Vector(at) + Vector((0, 0, 0.025)), (Vector(at) + Vector(knot)) / 2 + Vector((0, 0, 0.012)), knot], 0.009, "#d83b6a", "#f2c14e", sides=4)
    piece.add(ball((0.03, 0.024, 0.022), 7, 5).moved(knot), ROPE, sharp=90)


def _rope_of_ledge():
    """A rope down the wall, knotted for the hands, with what is left of it on the ground."""
    piece = Piece("ropeOfLedge")
    foot, top = LEDGE[3][1], LEDGE[4][1]
    knot = (0.25, 0, top + 0.035)
    _anchor(piece, knot, [(0.4, 0.13, top - 0.02), (0.41, -0.12, top - 0.02)])
    hang = [(0.02 + 0.006 * math.sin(i * 1.7), 0.006 * math.cos(i * 1.3), top - 0.06 - (top - foot - 0.1) * i / 16) for i in range(17)]
    loose = lambda p: 0.45 * smoothstep(top - 0.1, foot, p.z) if p.x < 0.1 else 0.0  # noqa: E731
    _cord(piece, [knot, (0.15, 0, top + 0.03), (0.07, 0, top + 0.015), (0.03, 0, top - 0.02), *hang], 0.015, sway=loose, glow=0.06, sides=6)
    for index in range(2, 16, 3):
        piece.add(ball((0.025, 0.025, 0.024), 7, 5).moved(hang[index]), ROPE, sway=loose, glow=0.06, sharp=90)
    # A sleeve where it rubs on the edge.
    piece.add(tube([(0.13, 0, top + 0.03), (0.07, 0, top + 0.018), (0.032, 0, top - 0.02), (0.022, 0, top - 0.08)], 0.027, 7), "#e07a2c", sharp=60)
    coil = [(-0.14 + math.cos(i / 9 * TAU) * (0.1 - i * 0.0012), 0.03 + math.sin(i / 9 * TAU) * (0.085 - i * 0.001), foot + 0.01 + i * 0.0014) for i in range(28)]
    _cord(piece, [hang[-1], (-0.03, 0.02, foot + 0.012), *coil], 0.015, glow=0.03, sides=5)
    return piece


def _rope_of_slide():
    """A rope lying down the slope: something to haul oneself up by."""
    piece = Piece("ropeOfSlide")
    top = SLIDE[3][1]
    knot = (-0.6, 0, top + 0.03)
    _anchor(piece, knot, [(-0.74, 0.17, top - 0.02), (-0.75, -0.16, top - 0.02)])
    path = [(x, 0.018 * math.sin(x * 9), float(_along(SLIDE, x)) - 0.05 * smoothstep(-0.62, -0.4, x) * smoothstep(0.5, 0.3, x) + 0.032) for x in np.linspace(-0.55, 0.5, 20)]
    _cord(piece, [knot, *path, (0.58, 0.06, SLIDE[4][1] + 0.015), (0.62, 0.16, SLIDE[4][1] + 0.015)], 0.015, glow=0.06, sides=6)
    for index in range(2, 18, 3):
        piece.add(ball((0.025, 0.025, 0.024), 7, 5).moved(path[index]), ROPE, glow=0.06, sharp=90)
    return piece


def build(only=None, pictures=None):
    """Every piece of the cave. Draws the grain of its rock in `pictures`."""
    if pictures:
        grain(os.path.join(pictures, "rooms-rock.webp"))
    around = [_corner("corner0", 41), _corner("corner1", 42)]
    sides = [_wall("wall0", 21, _fungi), _wall("wall1", 22, _shelves), _wall("wall2", 23, _quartz), *(_wall(f"wall{i}", 21 + i, None) for i in (3, 4, 5)), _gate("gate0", 31), _gate("gate1", 32)]
    lines = [_rope_of_ledge(), _rope_of_slide(), _stream()]
    grounds = []
    for name, make in GROUNDS.items():
        if only and name not in only:
            continue
        piece = Piece(name)
        make(piece, random.Random(len(name) * 17 + ord(name[0])))
        grounds.append(piece)
    plain = Piece("plain")
    plain.add(box(2.2, 2.2, 0.02).moved((0, 0, -0.04)), ROCK)
    plain = plain.done(shade=0)
    made = [piece.done(0.78, among=(plain,)) for piece in around + sides]
    made += [piece.done(0.4) for piece in lines]
    made += [piece.done(0.85, among=(made[0],)) for piece in grounds]
    bpy.data.objects.remove(plain)
    return made

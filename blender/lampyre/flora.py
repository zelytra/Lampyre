"""What lives in the dark and gives the cave its light: mushrooms, brackets, threads, moulds."""

import math

from mathutils import Vector

from .kit import TAU, ball, loft, mix, ring, smoothstep, tube
from .stone import rgb


def _tint(low, high, start, end):
    low, high = tuple(rgb(low)), tuple(rgb(high))
    return lambda p: mix(low, high, smoothstep(start, end, p.z))


def mushroom(piece, rough, at, tall, color, wide=None, bell=0.5, lean=None, detail=8):
    """A stalk that bends, and a cap lit from inside. `bell` is how far the cap closes down."""
    x, y, z = at
    wide = wide or tall * rough.uniform(0.3, 0.42)
    lean = lean or Vector((rough.uniform(-0.16, 0.16), rough.uniform(-0.16, 0.16))) * tall
    sway = lambda p: min(1.0, max(0.0, p.z - z) * 2.2)  # noqa: E731
    bend = [(x, y, z - 0.03), (x + lean.x * 0.25, y + lean.y * 0.25, z + tall * 0.4), (x + lean.x * 0.7, y + lean.y * 0.7, z + tall * 0.8), (x + lean.x, y + lean.y, z + tall)]
    foot = max(wide * 0.2, 0.0045)
    dim = tuple(c * 0.55 for c in rgb(color))
    piece.add(tube(bend, [foot * 1.5, foot, foot * 0.8, foot * 0.85], max(3, detail - 4), False), _tint("#33485a", dim, z, z + tall), sway=sway, glow=lambda p: 0.1 + 0.4 * smoothstep(z + tall * 0.3, z + tall, p.z), sharp=80)
    tip = Vector((x + lean.x, y + lean.y, z + tall))
    tilt = (-lean.y / tall * 50, lean.x / tall * 50, 0)
    phase = rough.uniform(0, 6)
    frill = lambda a: 1 + 0.045 * math.sin(a * 4 + phase) + 0.02 * math.sin(a * 7)  # noqa: E731
    outline = ((-0.36 * bell, 1.0), (-0.1 * bell, 0.97), (0.22, 0.74), (0.4, 0.4), (0.46, 0.1))
    cap = loft([ring((0, 0, h * wide), r * wide, r * wide, detail, frill) for h, r in outline], False, True).moved(tip, tilt)
    low, high = rgb(color), tuple(0.5 + 0.5 * c for c in rgb(color))
    edge = lambda p: (p - tip).length / wide  # noqa: E731
    piece.add(cap, lambda p: mix(tuple(c * 0.42 for c in low), tuple(low), smoothstep(0.35, 1.0, edge(p))), sway=sway, glow=lambda p: 0.42 + 0.5 * smoothstep(0.45, 1.0, edge(p)), sharp=80)
    gills = loft([ring((0, 0, h * wide), r * wide, r * wide, detail, frill if r > 0.5 else None) for h, r in ((-0.36 * bell, 1.0), (0.05, 0.16))], False, True).flipped().moved(tip, tilt)
    piece.add(gills, lambda p: mix(high, tuple(low), smoothstep(0.1, 0.9, edge(p))), sway=sway, glow=0.95, sharp=80)
    if tall > 0.09:
        piece.lamp(tip - Vector((0, 0, wide * 0.3)), color, min(2.6, wide * 30))


def cluster(piece, rough, at, color, count=5, tall=0.22, spread=0.09, other=None):
    """Mushrooms grow in families: a tall one, and the others leaning away from it."""
    for index in range(count):
        a = index * 2.4 + rough.uniform(-0.3, 0.3)
        out = spread * math.sqrt(index / max(1, count - 1)) if index else 0
        high = tall * (1 if index == 0 else rough.uniform(0.35, 0.78))
        lean = Vector((math.cos(a), math.sin(a))) * (0.05 + out * 0.5) * (high / tall)
        mushroom(piece, rough, (at[0] + math.cos(a) * out, at[1] + math.sin(a) * out, at[2]), high, other if other and index % 3 == 2 else color, lean=lean, bell=rough.uniform(0.35, 0.95), detail=8 if high > 0.16 else 6)


def brackets(piece, rough, at, way, color, count=4, size=0.1):
    """Shelves that grow one above the other on a wall. `way` is where the wall faces."""
    way = Vector((way[0], way[1], 0)).normalized()
    aside = Vector((-way.y, way.x, 0))
    low, high = rgb(color), tuple(0.45 + 0.55 * c for c in rgb(color))
    for index in range(count):
        big = size * rough.uniform(0.55, 1.05) * (1 - index * 0.1)
        foot = Vector(at) + aside * rough.uniform(-0.5, 0.5) * size * 1.5 + Vector((0, 0, index * size * 0.72))
        rows = []
        for height, out in ((0.0, 0.25), (-0.05, 0.95), (0.04, 1.0), (0.19, 0.3)):
            row = []
            for step in range(7):
                a = (step / 6 - 0.5) * math.pi * 1.06
                wave = 1 + 0.07 * math.sin(a * 5 + index)
                row.append(foot + (way * math.cos(a) + aside * math.sin(a) * 1.05) * big * out * wave + Vector((0, 0, height * big)) - way * 0.02)
            rows.append(row)
        piece.add(loft(rows, False, False), lambda p, f=foot, b=big: mix(tuple(c * 0.4 for c in low), high, smoothstep(0.55, 1.0, (p - f).length / b)), glow=lambda p, f=foot, b=big: 0.25 + 0.7 * smoothstep(0.6, 1.0, (p - f).length / b), sharp=70)
        piece.lamp(foot + way * big, color, size * 9)


def threads(piece, rough, at, color, count=5, long=0.24, spread=0.12):
    """Sticky threads that hang from a ledge, with a drop of light at the end."""
    for index in range(count):
        x, y = at[0] + rough.uniform(-1, 1) * spread, at[1] + rough.uniform(-1, 1) * spread
        drop = long * rough.uniform(0.4, 1)
        line = [(x, y, at[2]), (x, y, at[2] - drop)]
        loose = lambda p, t=at[2], d=drop: 0.9 * min(1.0, max(0.0, (t - p.z) / d)) ** 2  # noqa: E731
        piece.add(tube(line, 0.0022, 3, False), color, sway=loose, glow=0.35, sharp=80)
        piece.add(ball(0.0075, 4, 3).moved(line[1]), color, sway=0.9, glow=1.0, sharp=80)


def buttons(piece, rough, spots, color, size=0.012):
    """Young caps, like beads of light on the rock."""
    for x, y, z in spots:
        big = size * rough.uniform(0.6, 1.3)
        dome = loft([ring((x, y, z + h * big), r * big, r * big, 5) for h, r in ((-0.3, 1.0), (0.8, 0.55))], False, True)
        piece.add(dome, color, glow=rough.uniform(0.6, 1.0), sharp=80)


def crystals(piece, rough, at, way, color, count=6, tall=0.24):
    """Quartz at the foot of a wall: it holds the light of what grows around it."""
    way = Vector((way[0], way[1], 0)).normalized()
    aside = Vector((-way.y, way.x, 0))
    low, high = tuple(c * 0.12 for c in rgb(color)), tuple(c * 0.85 for c in rgb(color))
    for index in range(count):
        high_up = tall * rough.uniform(0.4, 1.0) * (1 - index * 0.06)
        wide = high_up * rough.uniform(0.13, 0.19)
        side = (index - (count - 1) / 2) / count
        foot = Vector(at) + aside * side * tall * 0.9 + way * rough.uniform(-0.02, 0.03)
        ahead = (Vector((0, 0, 1)) + aside * side * 1.5 + way * rough.uniform(0.1, 0.6)).normalized()
        turn = Vector((0, 0, 1)).rotation_difference(ahead).to_euler()
        prism = loft([ring((0, 0, h * high_up), r * wide, r * wide, 6) for h, r in ((-0.15, 0.8), (0.76, 1.0), (1.0, 0.06))], False, True)
        piece.add(prism.moved(foot, [math.degrees(a) for a in turn]), lambda p, f=foot, t=high_up: mix(low, high, smoothstep(0, t, (p - f).length)), glow=lambda p, f=foot, t=high_up: 0.05 + 0.3 * smoothstep(0, t, (p - f).length), sharp=20)
    piece.lamp(Vector(at) + way * 0.05 + Vector((0, 0, tall * 0.5)), color, 1.4)


def ring_of(rough, count, near, far, centre=(0, 0)):
    spots = []
    for index in range(count):
        a = index / count * TAU + rough.uniform(-0.3, 0.3)
        out = rough.uniform(near, far)
        spots.append((centre[0] + math.cos(a) * out, centre[1] + math.sin(a) * out))
    return spots

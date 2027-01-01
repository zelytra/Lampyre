"""What a modern caver wears and carries: harness, ropes, metal, helmet and lamp."""

import math

import bpy
import numpy as np
from mathutils import Vector, noise

from .kit import TAU, ball, box, linear, loft, mix, ring, smoothstep, tube
from .sculpt import Clay

WEB = "#23272c"
STEEL = "#c2c8cc"
DARK = "#2b2f34"
MUD = linear("#5b4632")


def muddy(color, much=1.0):
    """A suit that has been crawling: clay on the knees, the elbows, the seat and the boots."""
    base = color if callable(color) else (lambda _: linear(color))

    def tone(p):
        n = noise.noise(Vector(p) * 26) * 0.5 + noise.noise(Vector(p) * 70) * 0.3
        low = smoothstep(0.42, 0.1, p.z) * 0.75
        knee = math.exp(-(((p.z - 0.285) / 0.04) ** 2)) * (0.9 if p.y < 0 else 0.2)
        elbow = math.exp(-((p - Vector((math.copysign(0.152, p.x), 0.03, 0.63))).length / 0.04) ** 2) * 0.8
        seat = math.exp(-((p - Vector((0, 0.07, 0.5))).length / 0.06) ** 2) * 0.7
        dirt = smoothstep(0.3, 0.75, (low + knee + elbow + seat) * 0.72 + n * 0.75) * much
        clean = base(p)
        clean = linear(clean) if isinstance(clean, str) else clean
        return mix(tuple(c * (1 + 0.16 * n) for c in clean), MUD, min(0.85, dirt))

    return tone


def rope(color, fleck):
    """A caving rope: a woven sheath, with a fleck that runs along it."""
    low, high = linear(color), linear(fleck)
    return lambda p: high if math.sin(p.x * 310 + p.y * 270 + p.z * 290) > 0.55 else low


def _smooth(points, times=2, closed=True):
    for _ in range(times):
        moved = []
        for i, p in enumerate(points):
            if not closed and i in (0, len(points) - 1):
                moved.append(p)
                continue
            moved.append((points[i - 1] + p * 2 + points[(i + 1) % len(points)]) / 4)
        points = moved
    return points


def _band(points, out, width, thick, closed):
    """A flat strap through these points. `out` gives the way off the body at each."""
    count = len(points)
    loops = []
    for i, p in enumerate(points):
        ahead = points[(i + 1) % count] - points[i - 1] if closed or 0 < i < count - 1 else (points[1] - points[0] if i == 0 else points[-1] - points[-2])
        ahead.normalize()
        up = out[i].cross(ahead).normalized()
        off = ahead.cross(up).normalized()
        if off.dot(out[i]) < 0:
            off.negate()
        loops.append([p + up * width / 2, p + up * width / 2 + off * thick, p - up * width / 2 + off * thick, p - up * width / 2])
    if closed:
        loops.append([q.copy() for q in loops[0]])
    part = loft(loops, not closed, not closed)
    probe = part.faces[1]
    a, b, c = (part.points[i] for i in probe[:3])
    return part if (b - a).cross(c - a).dot(out[0]) > 0 else part.flipped()


def lathe(profile, count=16):
    """Turned on a lathe: (radius, height) from one end to the other."""
    return loft([ring((0, 0, z), max(r, 0.0004), max(r, 0.0004), count) for r, z in profile], True, True)


class Dresser:
    """Puts things on a body, each tied to what it lies on."""

    def __init__(self, model, body):
        self.model, self.body = model, body

    def add(self, part, color, bone=None, look="matte", **more):
        self.model.add(part, color, bone or self.body.follow, look, **more)

    def belt(self, centre, width, color, lift=None, steps=30, thick=0.004, out=0.001, look="matte", start=0, end=360):
        """A strap all around a limb or the trunk. `lift` moves it up or down with the angle."""
        points, ways = [], []
        whole = end - start >= 360
        count = steps if whole else steps + 1
        for index in range(count):
            a = math.radians(start + (end - start) * index / steps)
            way = Vector((math.cos(a), math.sin(a), 0))
            at = Vector(centre) + Vector((0, 0, lift(a) if lift else 0))
            points.append(self.body.around(at, way))
            ways.append(way)
        points = [p + w * out for p, w in zip(_smooth(points, 2, whole), ways)]
        self.add(_band(points, ways, width, thick, whole), color, look=look, sharp=50)
        return points

    def strap(self, path, width, color, thick=0.0035, out=0.002, per=5, look="matte"):
        """A strap laid on the body through a few places."""
        places = [Vector(p) for p in path]
        points, ways = [], []
        for i in range(len(places) - 1):
            a, b, c, d = places[max(i - 1, 0)], places[i], places[i + 1], places[min(i + 2, len(places) - 1)]
            for step in range(per + (i == len(places) - 2)):
                t = step / per
                p = 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
                at, normal = self.body.skin(p)
                points.append(at)
                ways.append(normal)
        ways = [w.normalized() for w in _smooth(ways, 3, False)]
        points = [p + w * out for p, w in zip(_smooth(points, 2, False), ways)]
        self.add(_band(points, ways, width, thick, False), color, look=look, sharp=50)
        return points

    def carabiner(self, at, bone, size=0.03, turn=(0, 0, 0), color=STEEL):
        path = []
        for i in range(13):
            a = i / 12 * TAU
            path.append((math.cos(a) * size * 0.27, 0, math.sin(a) * size * 0.5 + math.cos(a) * size * 0.06))
        self.add(tube(path, size * 0.075, 5, False).moved(at, turn), color, bone, "metal", sharp=80)

    def harness(self, accent):
        """The sit harness, the chest harness, and the metal that holds a life."""
        self.belt((0, 0.006, 0.588), 0.021, WEB, out=0.001, thick=0.006)
        self.belt((0, 0.006, 0.588), 0.005, accent, out=0.0062, thick=0.0015)
        for k in (1, -1):
            self.belt((0.055 * k, 0.0, 0.452), 0.019, WEB, lift=lambda a, k=k: 0.018 * math.cos(a) * k - 0.006 * math.sin(a), steps=18, thick=0.005)
            self.strap([(0.045 * k, -0.07, 0.462), (0.025 * k, -0.075, 0.52), (0.008 * k, -0.075, 0.572)], 0.013, WEB)
            self.strap([(0.06 * k, 0.07, 0.46), (0.05 * k, 0.08, 0.52), (0.045 * k, 0.07, 0.585)], 0.01, WEB, per=4)
            # Over the shoulder, and together in the back.
            self.strap([(0.012 * k, -0.08, 0.715), (0.045 * k, -0.07, 0.775), (0.056 * k, -0.02, 0.85), (0.05 * k, 0.04, 0.84), (0.02 * k, 0.08, 0.76), (0.0, 0.08, 0.72)], 0.014, WEB)
            buckle = self.body.around((0, 0.006, 0.588), (0.62 * k, -1, 0))
            self.add(box(0.022, 0.006, 0.02).moved(buckle + Vector((0.0035 * k, -0.008, 0)), (0, 0, 30 * k)), STEEL, "hips", "metal", bevel=0.0015)
        self.belt((0, 0.006, 0.718), 0.014, WEB, steps=26)
        ring_at = self.body.around((0, 0.006, 0.575), (0, -1, 0)) + Vector((0, -0.013, 0))
        loop = [(math.cos(i / 12 * TAU) * 0.014, 0, math.sin(i / 12 * TAU) * 0.012) for i in range(13)]
        self.add(tube(loop, 0.003, 6, False).moved(ring_at), STEEL, "hips", "metal", sharp=80)
        # The ascender on the chest, and its line to the ring.
        top = self.body.around((0, 0.006, 0.64), (0, -1, 0)) + Vector((0, -0.008, 0))
        self.add(box(0.02, 0.009, 0.034).moved(top), "#d8b13c", "spine", "metal", bevel=0.003)
        self.add(box(0.011, 0.008, 0.018).moved(top + Vector((0.006, -0.006, 0.002)), (0, 0, 8)), DARK, "spine", "soft", bevel=0.002)
        self.add(tube([ring_at + Vector((0, 0, 0.012)), top - Vector((0, 0, 0.018))], 0.003, 5), STEEL, "hips", "metal")
        self.add(tube([top + Vector((0, 0, 0.017)), self.body.around((0, 0.006, 0.712), (0, -1, 0)) + Vector((0, -0.004, 0))], 0.003, 5), WEB, "chest")
        # The descender hangs from the ring.
        below = ring_at + Vector((0.006, -0.006, -0.04))
        self.add(box(0.017, 0.004, 0.058).moved(below, (0, 0, 6)), "#b23c32", "hips", "metal", bevel=0.0018)
        for z in (0.014, -0.014):
            self.add(loft([ring((0, 0, d), 0.0085, 0.0085, 9) for d in (-0.004, 0.004)]).moved(below + Vector((0, -0.006, z)), (90, 0, 0)), STEEL, "hips", "metal", sharp=40)
        return ring_at

    def lanyards(self, ring_at, color, fleck):
        """The two short ropes one clips and unclips at each knot."""
        tone = rope(color, fleck)
        for k, far in ((1, 0.098), (-1, 0.104)):
            hook = Vector((far * k, -0.03, 0.548))
            path = [ring_at, ring_at + Vector((0.025 * k, -0.012, -0.045)), Vector((0.07 * k, -0.082, 0.505)), Vector((0.1 * k, -0.06, 0.515)), hook]
            self.add(tube(_curve(path, 4), 0.0045, 6), tone, lambda p: {"hips": 1.0}, sharp=80)
            self.carabiner(hook + Vector((0.004 * k, 0.0, -0.004)), "hips", 0.036, (0, 0, 70 * k))

    def rack(self, k, colors, start=-0.01):
        """Carabiners along a gear loop of the belt."""
        side = "gear.L" if k > 0 else "gear.R"
        places = [self.body.around((0, 0.006, 0.578), (math.cos(a) * k, math.sin(a), 0)) + Vector((0.008 * k, 0, 0)) for a in (-0.25, 0.1, 0.45, 0.8)]
        sag = [p - Vector((0, 0, 0.012 if 0 < i < 3 else 0)) for i, p in enumerate(places)]
        self.add(tube(_curve(sag, 3), 0.0026, 5), WEB, "hips", sharp=80)
        for index, color in enumerate(colors):
            at = sag[1].lerp(sag[2], index / max(1, len(colors) - 1) * 1.1 - 0.05) + Vector((0.002 * k, 0, -0.015))
            self.carabiner(at, side, 0.032, (4 * index, 0, 82 * k + index * 9), color)

    def coil(self, color, fleck, side=1, strands=6, thick=0.0062):
        """A rope worn across the chest, from a shoulder to the other hip."""
        tone = rope(color, fleck)
        centre = Vector((0, 0.008, 0.705))
        for strand in range(strands):
            points = []
            for index in range(27):
                a = index / 26 * TAU
                lift = 1.35 if math.cos(a) > 0 else 0.98
                way = Vector((math.cos(a) * side, math.sin(a) * 0.95, math.cos(a) * lift))
                row, high = strand % 3 - 1, strand // 3
                wave = math.sin(a * 3 + strand * 1.9) * 0.0035
                across = Vector((-lift * side, 0, 1)).normalized()
                points.append(self.body.around(centre, way) + way.normalized() * (0.008 + high * thick * 1.7) + across * (row * thick * 1.9 + wave))
            points = _smooth(points[:-1], 2)
            self.add(tube([*points, points[0]], thick, 6, False), tone, lambda p: {"chest": smoothstep(0.58, 0.72, p.z) + 0.01, "hips": smoothstep(0.66, 0.56, p.z), "spine": 0.25}, sharp=80)
        for a in (0.9, 3.9):
            # Two turns that hold the strands together.
            way = Vector((math.cos(a) * side, math.sin(a) * 0.95, math.cos(a) * (1.35 if math.cos(a) > 0 else 0.98)))
            at = self.body.around(centre, way) + way.normalized() * 0.014
            self.add(ball((0.017, 0.013, 0.017), 8, 6).moved(at), tone, None, sharp=80)


    def boots(self, color, sole="#1d1f22"):
        """The boots of the body, dark below and worn at the toe."""
        clay = self.body.boots
        thing = clay.mesh("boots", 1700)
        points = [tuple(v.co) for v in thing.data.vertices]
        faces = [tuple(p.vertices) for p in thing.data.polygons]
        bpy.data.objects.remove(thing)
        upper = muddy(color, 1.1)
        low = linear(sole)
        ties = []
        for x, _, z in points:
            side = ".L" if x > 0 else ".R"
            ties.append({"shin" + side: smoothstep(0.045, 0.085, z) + 0.001, "foot" + side: smoothstep(0.085, 0.045, z) + 0.001})
        self.model.take(points, faces, clay.slope(points), lambda p: low if p.z < 0.014 else upper(p), ties, "soft")

    def pads(self, color, trim):
        """Hard caps on the knees: one crawls more than one walks."""
        for k in (1, -1):
            at, out = self.body.skin((0.058 * k, -0.2, 0.287))
            turn = Vector((0, -1, 0)).rotation_difference(out).to_euler()
            angles = [math.degrees(a) for a in turn]
            self.add(ball((0.031, 0.0125, 0.041), 12, 8).moved(at + out * 0.001, angles), trim, look="soft")
            self.add(ball((0.0235, 0.0125, 0.03), 12, 8).moved(at + out * 0.0045, angles), color, look="soft")
            for z in (0.308, 0.264):
                self.belt((0.058 * k, 0.0, z), 0.009, WEB, steps=14, thick=0.0025)

    def kitbag(self, color, trim, tall=0.235, wide=0.056, at=(0, 0.128, 0.7)):
        """The tackle bag of the caver: a tube of welded tarpaulin with a drawn neck."""
        x, y, z = at
        rings = []
        for r, h in ((0.55, 0.0), (0.93, 0.006), (1.0, 0.02), (1.02, 0.35), (1.0, 0.62), (1.03, 0.8), (0.95, 0.92), (0.6, 0.985), (0.25, 1.0), (0.32, 1.05)):
            slump = lambda a, h=h: 1 + 0.03 * math.sin(a * 3 + h * 7) + 0.014 * math.sin(a * 7 - h * 11)
            rings.append(ring((x, y, z + (h - 0.5) * tall), wide * r, wide * r * 0.84, 18, slump))
        cloth, band = muddy(color, 0.6), linear(trim)
        self.add(loft(rings), lambda p: band if abs(p.z - (z - tall * 0.3)) < 0.008 or abs(p.z - (z + tall * 0.28)) < 0.008 else cloth(p), "pack", "soft", sharp=60)
        for k in (1, -1):
            path = [(0.03 * k, y - 0.03, z + tall * 0.42), (0.056 * k, 0.03, 0.852), (0.066 * k, -0.045, 0.8), (0.075 * k, -0.06, 0.72), (0.088 * k, -0.005, 0.64), (0.045 * k, y - 0.03, z - tall * 0.38)]
            shown = []
            for p in _curve(path, 5):
                near, out = self.body.skin(p)
                shown.append(near + out * 0.0075 if (p - near).length < 0.03 else p)
            self.add(tube(_smooth(shown, 2, False), (0.0085, 0.0028), 6), WEB, lambda p: {"chest": 1.0} if p.z > 0.68 and p.y < 0.06 else {"chest": 0.5, "pack": 0.5}, sharp=80)


def _curve(path, per):
    """A soft curve through a few places."""
    places = [Vector(p) for p in path]
    points = []
    for i in range(len(places) - 1):
        a, b, c, d = places[max(i - 1, 0)], places[i], places[i + 1], places[min(i + 2, len(places) - 1)]
        for step in range(per + (i == len(places) - 2)):
            t = step / per
            points.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3))
    return points


curve = _curve


def helmet(model, color, trim, lamps=1, stripe=None):
    """A moulded shell with a raised spine and vents, its lamp, its battery and its strap."""
    at = Vector((0, 0.007, 0.949))
    loops = []
    for level in range(9):
        t = level / 8
        out = math.cos(t * math.pi / 2) ** 0.62
        loop = []
        for index in range(30):
            a = index / 30 * TAU
            x, y = math.cos(a) * 0.0575 * max(out, 0.02), math.sin(a) * 0.07 * max(out, 0.02)
            z = math.sin(t * math.pi / 2) * 0.067
            spine = 0.0035 * smoothstep(0.02, 0.012, abs(x)) * smoothstep(0.05, 0.3, t)
            flank = 0.0025 * smoothstep(0.008, 0.0, abs(abs(x) - 0.036)) * smoothstep(0.1, 0.35, t)
            # Lower on the nape than over the eyes.
            drop = -0.016 * smoothstep(0.0, 0.07, y) * (1 - t)
            loop.append(at + Vector((x, y, z + spine + flank + drop)))
        loops.append(loop)
    lip = [at + (p - at) * 1.045 + Vector((0, 0, -0.002)) for p in loops[0]]
    under = [at + (p - at) * 0.94 + Vector((0, 0, -0.004)) for p in loops[0]]
    shell, pale = linear(color), linear(stripe or color)

    def tone(p):
        scratch = 1 + 0.12 * noise.noise(Vector(p) * 90)
        base = mix(shell, pale, 1.0 if stripe and abs(p.x) < 0.0155 else 0.0)
        return tuple(c * scratch for c in base)

    model.add(loft([under, lip, *loops], False, True), tone, "head", "soft", sharp=46)
    model.add(loft([[p + Vector((0, 0, 0.001)) for p in under], [at + (p - at) * 0.9 + Vector((0, 0, 0.01)) for p in loops[0]]], False, False).flipped(), DARK, "head")
    for k in (1, -1):
        for y in (-0.014, 0.01, 0.034):
            vent = box(0.004, 0.014, 0.006).moved((0.0505 * k, y + 0.004, 0.985), (0, -34 * k, 0))
            model.add(vent, "#101214", "head")
    for k in (1, -1):
        for y in (-0.016, 0.03):
            line = [(0.052 * k, y + 0.004, 0.945), (0.0465 * k, -0.002 + y * 0.4, 0.915), (0.032 * k, -0.022, 0.882), (0.0, -0.036, 0.8655)]
            model.add(tube(_curve(line, 3), (0.0032, 0.0014), 5), WEB, "head", sharp=80)
    if lamps == "sides":
        # A diver keeps the forehead free for the mask.
        for k in (1, -1):
            torch = lathe([(0.0, 0.0), (0.0095, 0.0), (0.0095, 0.04), (0.0135, 0.05), (0.0135, 0.06), (0.011, 0.06)], 12)
            model.add(torch.moved((0.066 * k, 0.018, 0.978), (88, 0, 0)), trim, "head", "soft")
            model.add(lathe([(0.0, 0.0), (0.0112, 0.0), (0.008, 0.002), (0.0, 0.002)], 12).moved((0.066 * k, -0.0405, 0.9759), (88, 0, 0)), "#fff6e0", "head", "glow")
            model.add(box(0.012, 0.022, 0.01).moved((0.058 * k, 0.0, 0.977)), DARK, "head", "soft", bevel=0.002)
        return
    # The lamp, on its plate.
    wide = 0.041 if lamps == 1 else 0.056
    face = at + Vector((0, -0.073, 0.025))
    model.add(box(wide, 0.018, 0.025).moved(face, (-9, 0, 0)), trim, "head", "soft", bevel=0.004)
    for k in (1, -1):
        lens = loft([ring((0, 0, d), r, r, 12) for d, r in ((0, 0.0098), (0.004, 0.0098), (0.0052, 0.007))], False, True)
        model.add(lens.moved(face + Vector((wide * 0.25 * k, -0.0085, 0.0005)), (81, 0, 0)), "#fff6e0", "head", "glow", sharp=40)
        rim = [(math.cos(i / 12 * TAU) * 0.0105, 0, math.sin(i / 12 * TAU) * 0.0105) for i in range(13)]
        model.add(tube(rim, 0.0016, 4, False).moved(face + Vector((wide * 0.25 * k, -0.01, 0.0005))), STEEL, "head", "metal")
    back = at + Vector((0, 0.075, 0.006))
    model.add(box(0.036, 0.017, 0.027).moved(back, (10, 0, 0)), trim, "head", "soft", bevel=0.004)
    cable = [face + Vector((0.018, 0.006, 0.006)), at + Vector((0.048, -0.045, 0.034)), at + Vector((0.06, 0.0, 0.027)), at + Vector((0.046, 0.05, 0.022)), back + Vector((0.014, -0.004, 0.006))]
    model.add(tube(_curve(cable, 4), 0.0019, 5), "#15171a", "head", sharp=80)


def head(model, skin, hair, beard=None, hood=None, tail=False, brows=None):
    """A face under a helmet: what the lamp of the others lights up."""
    clay = Clay((-0.06, -0.082, 0.845), (0.06, 0.078, 1.0), 0.0024)
    clay.add(clay.egg((0, 0.01, 0.948), (0.0435, 0.053, 0.048)))
    clay.add(clay.egg((0, -0.014, 0.915), (0.0345, 0.036, 0.044)), 0.014)
    clay.add(clay.egg((0, -0.034, 0.8835), (0.0165, 0.013, 0.012)), 0.012)
    clay.add(clay.limb((0, 0.016, 0.845), (0, 0.006, 0.895), 0.0275, 0.0285), 0.01)
    for k in (1, -1):
        clay.add(clay.egg((0.0245 * k, -0.031, 0.9215), (0.013, 0.012, 0.011)), 0.01)
        clay.add(clay.limb((0.008 * k, -0.0475, 0.9425), (0.028 * k, -0.037, 0.9425), 0.0058, 0.0045), 0.006)
        clay.cut(clay.egg((0.0165 * k, -0.0525, 0.9325), (0.0095, 0.0105, 0.0068)), 0.005)
        clay.add(clay.egg((0.0165 * k, -0.0375, 0.9325), (0.0088, 0.0082, 0.0078)), 0.002)
        clay.add(clay.egg((0.0075 * k, -0.0515, 0.9115), (0.0046, 0.0055, 0.0042)), 0.004)
        clay.add(clay.egg((0.0445 * k, 0.008, 0.924), (0.0055, 0.011, 0.0165)), 0.004)
    clay.add(clay.limb((0, -0.0455, 0.938), (0, -0.0605, 0.9145), 0.0047, 0.0068), 0.006)
    clay.add(clay.limb((-0.0105, -0.0465, 0.9005), (0.0105, -0.0465, 0.9005), 0.0036, 0.0036), 0.004)
    clay.add(clay.limb((-0.0085, -0.046, 0.895), (0.0085, -0.046, 0.895), 0.0042, 0.0042), 0.004)
    clay.cut(clay.limb((-0.012, -0.0525, 0.898), (0.012, -0.0525, 0.898), 0.0011, 0.0011), 0.002)
    if beard:
        rough = 0.0016 * clay.noise(260, 5)
        for shape in (clay.egg((0, -0.019, 0.888), (0.034, 0.034, 0.024)), clay.egg((0, -0.0475, 0.9065), (0.0145, 0.007, 0.0035))):
            clay.add(shape - rough - 0.0016, 0.003)
    if hood:
        neck = clay.limb((0, 0.016, 0.845), (0, 0.004, 0.9), 0.0345, 0.036)
        shell = np.minimum(clay.egg((0, 0.011, 0.942), (0.049, 0.0585, 0.062)), neck)
        face = clay.egg((0, -0.056, 0.917), (0.0305, 0.034, 0.041))
        clay.add(np.maximum(shell, -face), 0.003)
    thing = clay.mesh("head", 1900)
    points = [tuple(v.co) for v in thing.data.vertices]
    faces = [tuple(p.vertices) for p in thing.data.polygons]
    normals = clay.slope(points)
    bpy.data.objects.remove(thing)
    flesh, lips, dark = linear(skin), mix(linear(skin), linear("#a2403c"), 0.45), mix(linear(skin), (0.02, 0.01, 0.01), 0.55)
    locks = linear(hair)

    def tone(p):
        if hood:
            inside = ((p.x / 0.0305) ** 2 + ((p.z - 0.917) / 0.041) ** 2) < 1.04 and p.y < -0.02
            if not inside:
                return linear(hood)
        color = flesh
        for k in (1, -1):
            eye = Vector((p.x - 0.0165 * k, p.y + 0.045, p.z - 0.9325))
            if eye.length < 0.0058:
                return linear("#1b1512") if Vector((eye.x, 0, eye.z)).length < 0.0031 else linear("#d9d2c8")
            color = mix(color, dark, 0.5 * math.exp(-((eye.length / 0.0115) ** 2)))
            brow = abs(p.z - 0.9462 + abs(p.x - 0.018 * k) * 0.12)
            if brow < 0.0026 and 0.008 < p.x * k < 0.03 and p.y < -0.034:
                color = linear(brows or hair)
        if abs(p.z - 0.898) < 0.0058 and abs(p.x) < 0.0122 and p.y < -0.0445:
            color = lips
        if beard and p.y < 0.012:
            jaw = smoothstep(0.916, 0.9, p.z + 0.25 * abs(p.x) - (0.008 if abs(p.x) > 0.02 else 0)) * smoothstep(0.858, 0.866, p.z)
            upper = smoothstep(0.0045, 0.003, abs(p.z - 0.9072)) * smoothstep(0.017, 0.013, abs(p.x)) * (p.y < -0.04)
            mouth = math.exp(-(((p.z - 0.898) / 0.0045) ** 2) - ((p.x / 0.0105) ** 2)) if p.y < -0.0445 else 0
            color = mix(color, linear(beard), max(jaw * (1 - mouth), upper))
        # Hair down to the nape and the temples, the rest is under the helmet.
        if not hood and p.y > -0.004 and p.z > 0.902 + 0.3 * max(0, 0.02 - p.y) and abs(p.x) < 0.0475:
            color = mix(locks, color, smoothstep(0.035, 0.047, abs(p.x)) * (abs(p.y - 0.008) < 0.013))
        cheek = math.exp(-((Vector((abs(p.x) - 0.024, p.y + 0.042, p.z - 0.918)).length / 0.011) ** 2))
        return mix(color, lips, cheek * 0.3)

    # The neck gives way with the collar.
    ties = [{"head": smoothstep(0.855, 0.885, p[2]) + 0.01, "neck": smoothstep(0.89, 0.86, p[2])} for p in points]
    model.take(points, faces, normals, tone, ties, "soft")
    if tail:
        for index, (path, width) in enumerate((([(0, 0.058, 0.925), (0.004, 0.083, 0.9), (0.008, 0.086, 0.855), (0.004, 0.08, 0.815)], 0.014),)):
            model.add(tube(_curve(path, 4), [width * s for s in (0.6, 0.85, 1.0, 1.05, 1.1, 1.1, 1.05, 1.0, 0.95, 0.85, 0.7, 0.45, 0.15)], 8), hair, lambda p: {"head": smoothstep(0.84, 0.92, p.z) + 0.01, "chest": smoothstep(0.88, 0.82, p.z)}, sharp=80)


def gloves(model, color, palm):
    """Gloved hands, half closed around what they hold. The handle of a tool goes through."""
    clay = Clay((0.145, -0.085, 0.37), (0.225, 0.03, 0.535), 0.0026)
    clay.add(clay.limb((0.183, -0.012, 0.505), (0.1865, -0.016, 0.482), 0.0245, 0.0185), 0.006)
    clay.add(clay.limb((0.187, -0.015, 0.482), (0.19, -0.022, 0.462), 0.0165, 0.016), 0.01)
    clay.add(clay.limb((0.191, -0.011, 0.452), (0.194, -0.043, 0.45), 0.0125, 0.0125), 0.01)
    clay.add(clay.limb((0.195, -0.008, 0.43), (0.196, -0.049, 0.428), 0.0095, 0.0098), 0.01)
    for index, y in enumerate((-0.0515, -0.0375, -0.0235, -0.0105)):
        long = (1.0, 1.08, 1.03, 0.9)[index]
        a = (0.198, y, 0.426)
        b = (0.196, y, 0.426 - 0.024 * long)
        c = (0.18, y, 0.426 - 0.034 * long)
        d = (0.1675, y, 0.426 - 0.022 * long)
        for start, end in ((a, b), (b, c), (c, d)):
            clay.add(clay.limb(start, end, 0.0074, 0.0068), 0.002)
    for start, end in (((0.19, -0.046, 0.458), (0.1795, -0.0605, 0.438)), ((0.1795, -0.0605, 0.438), (0.1705, -0.054, 0.42))):
        clay.add(clay.limb(start, end, 0.0092, 0.0078), 0.004)
    clay.swell(0.0006 * clay.noise(150, 7))
    # Open at the wrist, where the sleeve goes in.
    clay.field = np.maximum(clay.field, clay.z - 0.508)
    thing = clay.mesh("glove", 760)
    points = [v.co.copy() for v in thing.data.vertices]
    faces = [tuple(p.vertices) for p in thing.data.polygons]
    normals = [Vector(n) for n in clay.slope(points)]
    bpy.data.objects.remove(thing)
    back, grip = linear(color), linear(palm)

    def tone(p):
        x = abs(p.x)
        inner = smoothstep(0.19, 0.183, x) if p.z < 0.47 else 0
        cuff = 1.0 if 0.494 < p.z < 0.5 else 0
        return tuple(c * (1 + 0.2 * noise.noise(Vector(p) * 80)) for c in mix(mix(back, grip, inner), grip, cuff))

    for side, k in ((".L", 1), (".R", -1)):
        put = [(p.x * k, p.y, p.z) for p in points]
        turned = [f if k > 0 else tuple(reversed(f)) for f in faces]
        ways = [(n.x * k, n.y, n.z) for n in normals]
        ties = [{"hand" + side: smoothstep(0.502, 0.484, p[2]) + 0.01, "fore" + side: smoothstep(0.484, 0.502, p[2])} for p in put]
        model.take(put, turned, ways, tone, ties, "soft")

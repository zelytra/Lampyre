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
    """What has been crawling: clay on the knees, the elbows, the seat and the boots.

    `color` is a colour, or an `Each` that knows its seams.
    """
    from .paint import Each, blend, rough, step

    def work(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        clean = color.work(p) if isinstance(color, Each) else np.tile(np.array(linear(color)), (len(p), 1))
        # Cloth is never one colour: folds fade, threads show.
        clean = clean * (1 + 0.14 * rough(p, 24, 1) + 0.1 * rough(p, 420, 2, 2))[:, None]
        low = step(0.4, 0.06, z) * 0.62
        knee = np.exp(-(((z - 0.285) / 0.045) ** 2)) * np.where(y < 0, 0.75, 0.15)
        elbow = np.exp(-(((x - 0.155) ** 2 + (y - 0.035) ** 2 + (z - 0.625) ** 2) / 0.0018)) * 0.75
        seat = np.exp(-((x**2 + (y - 0.075) ** 2 + (z - 0.5) ** 2) / 0.004)) * 0.6
        spots = rough(p, 34, 3, 4)
        smear = step(0.34, 0.72, (low + knee + elbow + seat) * 0.8 + spots * 0.55)
        drops = step(0.62, 0.7, rough(p, 150, 4, 2) + 0.2 * spots + 0.25 * low) * step(0.8, 0.45, z)
        mud = np.array(MUD) * (1 + 0.35 * rough(p, 90, 5))[:, None]
        return blend(clean, mud, np.minimum(0.9, np.maximum(smear * 0.88, drops * 0.8) * much))

    return Each(work)


def rope(color, fleck):
    """A caving rope: a woven sheath, with flecks that run along it."""
    from .paint import Each, blend, rough

    low, high = np.array(linear(color)), np.array(linear(fleck))

    def work(p):
        weave = np.sin(p @ np.array([820.0, 640, 760])) * np.sin(p @ np.array([-700.0, 790, 720]))
        sheath = np.tile(low, (len(p), 1)) * (0.86 + 0.16 * weave + 0.12 * rough(p, 60, 2))[:, None]
        return blend(sheath, high, (np.sin(p @ np.array([430.0, 370, -410])) > 0.62) * (weave > -0.4))

    return Each(work)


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

    def belt(self, centre, width, color, lift=None, steps=22, thick=0.004, out=0.001, look="matte", start=0, end=360):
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
        self.add(_band(points, ways, width, thick, whole), color, look=look, sharp=100)
        return points

    def strap(self, path, width, color, thick=0.0035, out=0.002, per=4, look="matte"):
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
        self.add(_band(points, ways, width, thick, False), color, look=look, sharp=100)
        return points

    def carabiner(self, at, bone, size=0.03, turn=(0, 0, 0), color=STEEL):
        path = []
        for i in range(11):
            a = i / 10 * TAU
            path.append((math.cos(a) * size * 0.27, 0, math.sin(a) * size * 0.5 + math.cos(a) * size * 0.06))
        self.add(tube(path, size * 0.075, 4, False).moved(at, turn), color, bone, "metal", sharp=100)

    def harness(self, accent):
        """The sit harness, the chest harness, and the metal that holds a life."""
        self.belt((0, 0.006, 0.588), 0.021, WEB, out=0.001, thick=0.006)
        self.belt((0, 0.006, 0.588), 0.005, accent, out=0.0062, thick=0.0015)
        for k in (1, -1):
            self.belt((0.055 * k, 0.0, 0.452), 0.019, WEB, lift=lambda a, k=k: 0.018 * math.cos(a) * k - 0.006 * math.sin(a), steps=13, thick=0.005)
            self.strap([(0.045 * k, -0.07, 0.462), (0.025 * k, -0.075, 0.52), (0.008 * k, -0.075, 0.572)], 0.013, WEB)
            self.strap([(0.06 * k, 0.07, 0.46), (0.05 * k, 0.08, 0.52), (0.045 * k, 0.07, 0.585)], 0.01, WEB, per=4)
            # Over the shoulder, and together in the back.
            self.strap([(0.012 * k, -0.08, 0.715), (0.045 * k, -0.07, 0.775), (0.056 * k, -0.02, 0.85), (0.05 * k, 0.04, 0.84), (0.02 * k, 0.08, 0.76), (0.0, 0.08, 0.72)], 0.014, WEB)
            buckle = self.body.around((0, 0.006, 0.588), (0.62 * k, -1, 0))
            self.add(box(0.022, 0.006, 0.02).moved(buckle + Vector((0.0035 * k, -0.008, 0)), (0, 0, 30 * k)), STEEL, "hips", "metal", bevel=0.0015)
        self.belt((0, 0.006, 0.718), 0.014, WEB, steps=18)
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
            self.add(tube(_curve(path, 4), 0.0045, 6), tone, lambda p: {"hips": 1.0}, sharp=80, detail=0.6)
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
            for index in range(23):
                a = index / 22 * TAU
                lift = 1.35 if math.cos(a) > 0 else 0.98
                way = Vector((math.cos(a) * side, math.sin(a) * 0.95, math.cos(a) * lift))
                row, high = strand % 3 - 1, strand // 3
                wave = math.sin(a * 3 + strand * 1.9) * 0.0035
                across = Vector((-lift * side, 0, 1)).normalized()
                points.append(self.body.around(centre, way) + way.normalized() * (0.008 + high * thick * 1.7) + across * (row * thick * 1.9 + wave))
            points = _smooth(points[:-1], 2)
            self.add(tube([*points, points[0]], thick, 5, False), tone, lambda p: {"chest": smoothstep(0.58, 0.72, p.z) + 0.01, "hips": smoothstep(0.66, 0.56, p.z), "spine": 0.25}, sharp=80, detail=0.5)
        for a in (0.9, 3.9):
            # Two turns that hold the strands together.
            way = Vector((math.cos(a) * side, math.sin(a) * 0.95, math.cos(a) * (1.35 if math.cos(a) > 0 else 0.98)))
            at = self.body.around(centre, way) + way.normalized() * 0.014
            self.add(ball((0.017, 0.013, 0.017), 8, 6).moved(at), tone, None, sharp=80)


    def boots(self, color, sole="#1d1f22"):
        """The boots of the body, dark below and worn at the toe."""
        clay = self.body.boots
        thing = clay.mesh("boots", 1100)
        points = [tuple(v.co) for v in thing.data.vertices]
        faces = [tuple(p.vertices) for p in thing.data.polygons]
        bpy.data.objects.remove(thing)
        from .paint import Each, blend, step

        upper, low = muddy(color, 0.8), linear(sole)
        ties = []
        for x, _, z in points:
            side = ".L" if x > 0 else ".R"
            ties.append({"shin" + side: smoothstep(0.045, 0.085, z) + 0.001, "foot" + side: smoothstep(0.085, 0.045, z) + 0.001})
        self.model.take(points, faces, clay.slope(points), Each(lambda p: blend(upper.work(p), low, step(0.0165, 0.015, p[:, 2]))), ties, "soft")

    def pads(self, color, trim):
        """Hard caps on the knees: one crawls more than one walks."""
        for k in (1, -1):
            at, out = self.body.skin((0.058 * k, -0.2, 0.287))
            turn = Vector((0, -1, 0)).rotation_difference(out).to_euler()
            angles = [math.degrees(a) for a in turn]
            self.add(ball((0.031, 0.0125, 0.041), 10, 6).moved(at + out * 0.001, angles), trim, look="soft")
            self.add(ball((0.0235, 0.0125, 0.03), 10, 6).moved(at + out * 0.0045, angles), color, look="soft")
            for z in (0.308, 0.264):
                self.belt((0.058 * k, 0.0, z), 0.009, WEB, steps=10, thick=0.003, out=0.003)

    def kitbag(self, color, trim, tall=0.235, wide=0.056, at=(0, 0.128, 0.7)):
        """The tackle bag of the caver: a tube of welded tarpaulin with a drawn neck."""
        x, y, z = at
        rings = []
        for r, h in ((0.55, 0.0), (0.93, 0.006), (1.0, 0.02), (1.02, 0.35), (1.0, 0.62), (1.03, 0.8), (0.95, 0.92), (0.6, 0.985), (0.25, 1.0), (0.32, 1.05)):
            slump = lambda a, h=h: 1 + 0.03 * math.sin(a * 3 + h * 7) + 0.014 * math.sin(a * 7 - h * 11)
            rings.append(ring((x, y, z + (h - 0.5) * tall), wide * r, wide * r * 0.84, 18, slump))
        from .paint import Each, blend

        cloth, band = muddy(color, 0.5), linear(trim)
        stripes = lambda p: np.minimum(np.abs(p[:, 2] - (z - tall * 0.3)), np.abs(p[:, 2] - (z + tall * 0.28))) < 0.008
        self.add(loft(rings), Each(lambda p: blend(cloth.work(p), band, stripes(p))), "pack", "soft", sharp=60)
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
    for level in range(7):
        t = level / 6
        out = math.cos(t * math.pi / 2) ** 0.62
        loop = []
        for index in range(24):
            a = index / 24 * TAU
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
    from .paint import Each, blend, rough, step

    shell, pale = np.array(linear(color)), np.array(linear(stripe or color))

    def work(p):
        x = np.abs(p[:, 0])
        base = blend(np.tile(shell, (len(p), 1)), pale, (x < 0.0155) * bool(stripe))
        base = blend(base, shell * 0.35, (np.abs(x - 0.0168) < 0.0009) * bool(stripe))
        # Rock leaves its marks on a helmet.
        scratch = step(0.5, 0.62, rough(p * np.array([1, 1, 3.5]), 120, 6, 2)) * step(0.1, 0.5, rough(p, 30, 7))
        dust = step(0.25, 0.8, rough(p, 40, 8)) * 0.4
        return blend(blend(base * (1 + 0.1 * rough(p, 50, 9))[:, None], np.array(linear("#8f9394")), scratch * 0.55), np.array(MUD), dust)

    tone = Each(work)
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


def head(model, skin, hair, beard=None, hood=None, tail=False, brows=None, iris="#4a3322", fine=False):
    """A face under a helmet: what the lamp of the others lights up."""
    clay = Clay((-0.06, -0.082, 0.845), (0.06, 0.078, 1.0), 0.0024)
    clay.add(clay.egg((0, 0.01, 0.948), (0.0435, 0.053, 0.048)))
    jaw = (0.031, 0.035, 0.043) if fine else (0.0345, 0.036, 0.044)
    clay.add(clay.egg((0, -0.014, 0.915), jaw), 0.014)
    clay.add(clay.egg((0, -0.034, 0.8845 if fine else 0.8835), (0.0115, 0.0115, 0.011) if fine else (0.0165, 0.013, 0.012)), 0.012)
    clay.add(clay.limb((0, 0.016, 0.845), (0, 0.006, 0.895), 0.0275, 0.0285), 0.01)
    for k in (1, -1):
        clay.add(clay.egg((0.0245 * k, -0.031, 0.9215), (0.013, 0.012, 0.011)), 0.01)
        clay.add(clay.limb((0.008 * k, -0.0475, 0.9425), (0.028 * k, -0.037, 0.9425), 0.0042 if fine else 0.0058, 0.0034 if fine else 0.0045), 0.008)
        clay.cut(clay.egg((0.0165 * k, -0.0525, 0.9325), (0.0095, 0.0105, 0.0068)), 0.005)
        clay.add(clay.egg((0.0165 * k, -0.0375, 0.9325), (0.0088, 0.0082, 0.0078)), 0.002)
        clay.add(clay.egg((0.0075 * k, -0.0515, 0.9115), (0.0046, 0.0055, 0.0042)), 0.004)
        clay.add(clay.egg((0.0445 * k, 0.008, 0.924), (0.0055, 0.011, 0.0165)), 0.004)
    clay.add(clay.limb((0, -0.0455, 0.938), (0, -0.0585 if fine else -0.0605, 0.9145), 0.004 if fine else 0.0047, 0.0054 if fine else 0.0068), 0.006)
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
    thing = clay.mesh("head", 1500)
    points = [tuple(v.co) for v in thing.data.vertices]
    faces = [tuple(p.vertices) for p in thing.data.polygons]
    normals = clay.slope(points)
    bpy.data.objects.remove(thing)
    from .paint import Each, blend, rough, step

    flesh, lips = np.array(linear(skin)), np.array(mix(linear(skin), linear("#a2403c"), 0.5))
    locks, hairy = np.array(linear(hair)), np.array(linear(brows or hair))

    def work(p):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        side = np.abs(x)
        front = y < -0.02
        face = np.tile(flesh, (len(p), 1)) * (1 + 0.1 * rough(p, 60, 1) + 0.05 * rough(p, 400, 2, 2))[:, None]
        # Blood under the skin: cheeks, nose, ears.
        warm = np.exp(-(((side - 0.025) ** 2 + (y + 0.042) ** 2 + (z - 0.917) ** 2) / 0.00014)) * 0.34
        warm = np.maximum(warm, np.exp(-((x**2 + (y + 0.062) ** 2 + (z - 0.915) ** 2) / 0.00006)) * 0.4)
        face = blend(face, lips, np.maximum(warm, (side > 0.044) * 0.3))
        ex, ez = side - 0.0165, z - 0.9325
        socket = np.exp(-(((ex / 0.0135) ** 2) + (ez / 0.009) ** 2)) * front
        face = blend(face, flesh * 0.45, socket * 0.55)
        lid = np.abs(ez) / 0.0036 + (ex / 0.0082) ** 2
        opened = (lid < 1) & front
        from_iris = np.hypot(x - 0.0165 * np.sign(x) - 0.0004, ez - 0.0006)
        eye = np.tile(np.array(linear("#cfc8bd")), (len(p), 1))
        eye = blend(eye, linear(iris), from_iris < 0.0029)
        eye = blend(eye, (0.004, 0.004, 0.005), from_iris < 0.0014)
        eye = blend(eye, (0.9, 0.95, 1), np.hypot(x - 0.0165 * np.sign(x) - 0.0014, ez - 0.0017) < 0.0007)
        face[opened] = eye[opened]
        lash = (np.abs(lid - 1) < 0.34) & (ez > -0.001) & front
        face = blend(face, hairy * 0.25, lash * 0.9)
        arch = 0.9455 + 0.0016 * np.cos((side - 0.019) * 130) - 0.0018
        brow = step(0.0022, 0.0012, np.abs(z - arch)) * step(0.0068, 0.009, side) * step(0.031, 0.027, side) * front
        face = blend(face, hairy, brow * (0.75 + 0.3 * rough(p, 500, 3, 1)))
        mouth = (((side / 0.0128) ** 2 + ((z - 0.8982) / 0.0052) ** 2) < 1) & (y < -0.042)
        face = blend(face, lips * (0.62 if fine else 0.8), mouth * 0.85)
        face = blend(face, flesh * 0.16, (np.abs(z - 0.8984) < 0.0007) & (side < 0.0118) & (y < -0.042))
        nostril = (np.hypot(side - 0.0045, z - 0.9088) < 0.0017) & (y < -0.05)
        face = blend(face, flesh * 0.2, nostril * 0.9)
        if beard:
            strands = 0.8 + 0.35 * rough(p * np.array([1, 1, 0.35]), 420, 4, 2)
            jaw = step(0.917, 0.905, z + 0.3 * np.maximum(0, 0.03 - side) * (side < 0.018)) * step(0.86, 0.868, z) * step(0.016, 0.006, y)
            upper = step(0.0046, 0.0034, np.abs(z - 0.9068)) * step(0.019, 0.015, side) * (y < -0.038)
            face = blend(face, np.array(linear(beard)) * strands[:, None], np.maximum(jaw * (1 - mouth), upper) * 0.95)
        # Hair down to the nape and the temples: the rest is under the helmet.
        nape = step(-0.006, 0.002, y + 0.25 * np.maximum(0, 0.93 - z)) * step(0.898, 0.904, z) * (side < 0.0475)
        ear = step(0.014, 0.012, np.hypot(y - 0.008, (z - 0.924) * 0.7)) * (side > 0.042)
        strands = 0.75 + 0.4 * rough(p * np.array([1, 1, 0.25]), 380, 5, 2)
        face = blend(face, locks * strands[:, None], nape * (1 - ear))
        # A smudge: nobody stays clean down here.
        face = blend(face, np.array(MUD), step(0.5, 0.85, rough(p, 42, 11)) * 0.5)
        if hood:
            inside = ((x / 0.0305) ** 2 + ((z - 0.917) / 0.041) ** 2 < 1.05) & front
            rubber = np.array(linear(hood)) * (1 + 0.1 * rough(p, 200, 6))[:, None]
            face = np.where(inside[:, None], face, rubber)
        return face

    tone = Each(work)
    # The neck gives way with the collar.
    ties = [{"head": smoothstep(0.855, 0.885, p[2]) + 0.01, "neck": smoothstep(0.89, 0.86, p[2])} for p in points]
    model.take(points, faces, normals, tone, ties, "soft", detail=2.1)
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
    thing = clay.mesh("glove", 560)
    points = [v.co.copy() for v in thing.data.vertices]
    faces = [tuple(p.vertices) for p in thing.data.polygons]
    normals = [Vector(n) for n in clay.slope(points)]
    bpy.data.objects.remove(thing)
    from .paint import Each, blend, rough, step

    back, grip = np.array(linear(color)), np.array(linear(palm))

    def work(p):
        x, z = np.abs(p[:, 0]), p[:, 2]
        inner = step(0.1895, 0.1885, x) * (z < 0.472)
        cloth = blend(np.tile(back, (len(p), 1)), grip, np.maximum(inner, (z > 0.493) & (z < 0.5)))
        cloth = blend(cloth, back * 0.4, np.abs(x - 0.189) < 0.0007)
        return blend(cloth * (1 + 0.16 * rough(p, 70, 1) + 0.1 * rough(p, 500, 2, 1))[:, None], np.array(MUD), step(0.2, 0.8, rough(p, 60, 3)) * 0.6)

    tone = Each(work)

    for side, k in ((".L", 1), (".R", -1)):
        put = [(p.x * k, p.y, p.z) for p in points]
        turned = [f if k > 0 else tuple(reversed(f)) for f in faces]
        ways = [(n.x * k, n.y, n.z) for n in normals]
        ties = [{"hand" + side: smoothstep(0.502, 0.484, p[2]) + 0.01, "fore" + side: smoothstep(0.484, 0.502, p[2])} for p in put]
        model.take(put, turned, ways, tone, ties, "soft")

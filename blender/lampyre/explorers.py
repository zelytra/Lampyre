"""The six explorers: one skeleton and one set of moves, six builds, hats and tools.

Everybody stands one unit tall without their hat and looks towards -y, their left hand on +x.
"""

import math
import random

from mathutils import Vector

from . import rig as rigs
from .kit import TAU, Model, ball, bake_shade, box, linear, loft, mix, ring, smoothstep, tube

ROLES = {
    "lamplighter": {"tint": "#ffb347", "coat": "#5d6886", "skin": "#e0b08c", "hair": "#8a3b1e", "girth": 0.95},
    "surveyor": {"tint": "#6db6ff", "coat": "#7d715a", "skin": "#8d5a3c", "hair": "#231a17", "girth": 1.0},
    "dowser": {"tint": "#43d6c2", "coat": "#437785", "skin": "#d9a982", "hair": "#d8d3c8", "girth": 0.96},
    "timberer": {"tint": "#e0835a", "coat": "#86614a", "skin": "#d39a78", "hair": "#a4532a", "girth": 1.2},
    "herbalist": {"tint": "#a5d75b", "coat": "#647f55", "skin": "#b98260", "hair": "#3a2b22", "girth": 1.0},
    "whistler": {"tint": "#dc86dc", "coat": "#745b8c", "skin": "#eec3a4", "hair": "#4b2f5c", "girth": 0.92},
}

# Enough for a close look, light enough for six of them on a phone.
MOST = 6500

LEATHER = "#805a42"
DARK_LEATHER = "#5c4232"
WOOL = "#55636f"
WOOD = "#a67c4f"
BRASS = "#d9a94e"
IRON = "#59626a"
IVORY = "#e8dcc0"


def _pair(name, parent, head, tail):
    """A limb on each side of the body."""
    both = {}
    for side, sign in ((".L", 1), (".R", -1)):
        owner = parent if parent in ("hips", "chest") else parent + side
        both[name + side] = (owner, (head[0] * sign, *head[1:]), (tail[0] * sign, *tail[1:]))
    return both


BONES = {
    "root": (None, (0, 0, 0), (0, 0, 0.12)),
    "hips": ("root", (0, 0, 0.34), (0, 0, 0.42)),
    "spine": ("hips", (0, 0, 0.42), (0, 0, 0.51)),
    "chest": ("spine", (0, 0, 0.51), (0, 0, 0.62)),
    "head": ("chest", (0, 0, 0.63), (0, 0, 0.85)),
    "eyes": ("head", (0, -0.11, 0.762), (0, -0.11, 0.80)),
    "hat": ("head", (0, 0.01, 0.87), (0, 0.01, 1.05)),
    **_pair("arm", "chest", (0.112, 0, 0.58), (0.165, 0, 0.475)),
    **_pair("fore", "arm", (0.165, 0, 0.475), (0.195, -0.015, 0.375)),
    **_pair("hand", "fore", (0.195, -0.015, 0.375), (0.2, -0.02, 0.315)),
    **_pair("leg", "hips", (0.06, 0, 0.335), (0.062, -0.004, 0.185)),
    **_pair("shin", "leg", (0.062, -0.004, 0.185), (0.062, 0.004, 0.05)),
    **_pair("foot", "shin", (0.062, 0.004, 0.05), (0.062, -0.08, 0.015)),
    "tail": ("hips", (0, 0.08, 0.36), (0, 0.13, 0.2)),
    "scarf": ("chest", (-0.05, 0.075, 0.61), (-0.08, 0.14, 0.47)),
    "lamp": ("chest", (0, 0.13, 0.5), (0, 0.15, 0.38)),
    "tool": ("hand.R", (-0.2, -0.03, 0.335), (-0.2, -0.03, 0.5)),
}


def _trunk(point):
    """What the coat follows: the trunk, and the legs under the belt."""
    z = point.z
    if z < 0.38:
        pull = smoothstep(0.38, 0.22, z) * 0.55
        left = smoothstep(-0.07, 0.07, point.x)
        behind = smoothstep(0.03, 0.12, point.y) * smoothstep(0.38, 0.24, z) * 0.6
        rest = 1 - behind
        return {
            "hips": (1 - pull) * rest,
            "leg.L": pull * left * rest,
            "leg.R": pull * (1 - left) * rest,
            "tail": behind,
        }
    low = smoothstep(0.38, 0.47, z)
    high = smoothstep(0.47, 0.56, z)
    return {"hips": 1 - low, "spine": low * (1 - high), "chest": high}


def _sleeve(side):
    def ties(point):
        z = point.z
        bend = smoothstep(0.505, 0.445, z)
        hold = smoothstep(0.545, 0.6, z) * 0.6
        return {"chest": hold, "arm" + side: (1 - bend) * (1 - hold), "fore" + side: bend * (1 - hold)}

    return ties


def _trouser(side):
    def ties(point):
        bend = smoothstep(0.215, 0.155, point.z)
        return {"leg" + side: 1 - bend, "shin" + side: bend}

    return ties


def _both(model, part, color, bone, **how):
    """The same piece on each side. `bone` is given the side it is for."""
    model.add(part, color, bone(".L"), **how)
    model.add(part.mirrored(), color, bone(".R"), **how)


def _body(model, look):
    girth, coat, tint = look["girth"], look["coat"], look["tint"]
    _both(
        model,
        tube([(0.062, 0, 0.36), (0.063, -0.003, 0.25), (0.062, -0.004, 0.185), (0.062, 0, 0.1)], [0.056, 0.052, 0.047, 0.042], 10, False),
        WOOL,
        _trouser,
    )
    shaft = tube([(0.062, 0.002, 0.035), (0.062, 0.004, 0.09), (0.062, 0.002, 0.14)], [0.045, 0.043, 0.05], 10)
    foot = ball((0.05, 0.085, 0.045), 10, 6).moved((0.063, -0.026, 0.036))
    foot = foot.bent(lambda p: Vector((p.x, p.y, max(p.z, 0.004))))
    _both(model, shaft, LEATHER, lambda side: "shin" + side, smooth=1)
    _both(model, foot, DARK_LEATHER, lambda side: "foot" + side, smooth=1)
    cuff = tube([(0.062, 0.002, 0.128), (0.062, 0.002, 0.15)], [0.055, 0.055], 10)
    _both(model, cuff, mix(linear(LEATHER), linear(IVORY), 0.35), lambda side: "shin" + side, bevel=0.006)

    def pleats(depth):
        return lambda angle: 1 + math.sin(angle * 8) * depth

    loops = [
        ring((0, 0.008, 0.185), 0.172 * girth, 0.15 * girth, 32, pleats(0.05)),
        ring((0, 0.008, 0.206), 0.166 * girth, 0.145 * girth, 32, pleats(0.045)),
        ring((0, 0.008, 0.21), 0.165 * girth, 0.144 * girth, 32, pleats(0.045)),
        ring((0, 0.006, 0.26), 0.15 * girth, 0.132 * girth, 32, pleats(0.03)),
        ring((0, 0, 0.35), 0.118 * girth, 0.104 * girth, 32, pleats(0.008)),
        ring((0, 0, 0.395), 0.108 * girth, 0.095 * girth, 32),
        ring((0, 0.002, 0.46), 0.116 * girth, 0.1 * girth, 32),
        ring((0, 0.004, 0.54), 0.122 * girth, 0.096 * girth, 32),
        ring((0, 0.004, 0.59), 0.106 * girth, 0.08 * girth, 32),
        ring((0, 0.002, 0.625), 0.06, 0.055, 32),
    ]
    cloth, trim = linear(coat), linear(tint)

    def coating(point):
        hem = smoothstep(0.2095, 0.2065, point.z)
        front = smoothstep(0.02, 0.012, abs(point.x)) if point.y < 0 and point.z < 0.6 else 0
        worn = mix(cloth, mix(cloth, (0.5, 0.45, 0.4), 0.35), smoothstep(0.32, 0.19, point.z) * 0.6)
        return mix(mix(worn, trim, hem * 0.85), mix(cloth, (0, 0, 0), 0.6), front)

    model.add(loft(loops, False, False), coating, _trunk, thick=0.014)
    belt = loft(
        [ring((0, 0, z), 0.116 * girth + out, 0.103 * girth + out, 24) for z, out in ((0.372, 0), (0.375, 0.008), (0.403, 0.008), (0.406, 0))],
        False,
        False,
    )
    model.add(belt, LEATHER, _trunk)
    model.add(box(0.05, 0.014, 0.042).moved((0, -0.111 * girth, 0.389)), BRASS, "spine", "metal", bevel=0.005)
    for z in (0.45, 0.5, 0.55):
        model.add(ball((0.01, 0.007, 0.01), 8, 5).moved((0.034, -0.099 * girth, z)), BRASS, _trunk, "metal")
    pouch = box(0.065, 0.04, 0.06).moved((0.1 * girth, -0.06, 0.352), (0, 0, 52))
    model.add(pouch, LEATHER, "hips", bevel=0.012)

    wide = 0.112 + (girth - 1) * 0.05
    path = [(wide - 0.02, 0, 0.592), (wide + 0.012, 0, 0.555), (0.165, 0, 0.475), (0.186, -0.01, 0.41), (0.193, -0.014, 0.378)]
    thick = 1 + (girth - 1) * 0.8
    _both(model, tube(path, [0.046 * thick, 0.048 * thick, 0.042 * thick, 0.041 * thick, 0.047 * thick], 12), coat, _sleeve, smooth=1)
    band = tube([(0.189, -0.012, 0.395), (0.194, -0.015, 0.37)], [0.052 * thick, 0.054 * thick], 12)
    _both(model, band, tint, lambda side: "fore" + side, bevel=0.006)
    palm = ball((0.034, 0.03, 0.042), 10, 6).moved((0.2, -0.02, 0.335))
    thumb = ball((0.013, 0.014, 0.024), 8, 5).moved((0.182, -0.046, 0.342), (25, 0, 0))
    _both(model, palm + thumb, DARK_LEATHER, lambda side: "hand" + side, smooth=1)


def _scarf(model, tint):
    """Wound twice around the neck, with an end that flies behind."""
    for z, out, lean in ((0.618, 0.074, 6), (0.642, 0.068, -8)):
        loops = []
        for index in range(20):
            angle = index / 20 * TAU
            centre = Vector((math.cos(angle) * out, math.sin(angle) * out * 0.95, z + math.sin(angle + lean) * 0.006))
            across = Vector((math.cos(angle), math.sin(angle), 0))
            loops.append([centre + across * math.cos(a) * 0.028 + Vector((0, 0, math.sin(a) * 0.024)) for a in (i / 8 * TAU for i in range(8))])
        loops.append(loops[0])
        model.add(loft(loops, False, False), tint, "chest")
    deep = mix(linear(tint), (0, 0, 0), 0.25)
    path = [(-0.045, 0.07, 0.625), (-0.06, 0.1, 0.585), (-0.07, 0.122, 0.53), (-0.085, 0.14, 0.47)]
    end = tube(path, [(0.026, 0.012), (0.034, 0.011), (0.038, 0.01), (0.044, 0.008)], 8)
    model.add(end, lambda p: deep if 0.49 < p.z < 0.545 else tint, lambda p: {"scarf": smoothstep(0.62, 0.57, p.z) + 0.01, "chest": smoothstep(0.57, 0.62, p.z)}, smooth=1)


FACE = Vector((0, 0.0, 0.762))


def _skull(grow=1.0):
    """A head: round on top, narrower at the jaw."""
    head = ball((0.134 * grow, 0.126 * grow, 0.14 * grow), 20, 14)

    def jaw(p):
        slim = 1 - 0.2 * smoothstep(0.01, -0.13, p.z)
        return Vector((p.x * slim, p.y * (1 - 0.08 * smoothstep(0, -0.13, p.z)), p.z))

    return head.bent(jaw).moved(FACE)


def _head(model, look, beard=False, hair="short"):
    skin = linear(look["skin"])
    blush = mix(skin, (0.75, 0.16, 0.1), 0.35)

    def face(p):
        cheek = min((p - Vector((side * 0.075, -0.1, 0.725))).length for side in (-1, 1))
        return mix(blush, skin, smoothstep(0.012, 0.045, cheek))

    model.add(_skull(), face, "head")
    for side in (-1, 1):
        model.add(ball((0.02, 0.028, 0.035), 8, 6).moved((side * 0.132, 0.008, 0.752), (0, 0, side * 20)), blush, "head")
        model.add(ball((0.0165, 0.01, 0.025), 10, 8).moved((side * 0.048, -0.121, 0.765)), "#1b1410", "eyes")
        model.add(ball((0.0055, 0.004, 0.0065), 6, 5).moved((side * 0.048 + 0.006, -0.131, 0.776)), "#ffffff", "eyes")
        brow = tube([(side * 0.028, -0.128, 0.806), (side * 0.05, -0.126, 0.814), (side * 0.074, -0.113, 0.808)], [0.006, 0.008, 0.004], 6)
        model.add(brow, look["hair"], "head")
    model.add(ball((0.019, 0.022, 0.018), 10, 7).moved((0, -0.136, 0.735)), blush, "head", smooth=1)
    smile = tube([(-0.022, -0.121, 0.697), (0, -0.126, 0.69), (0.022, -0.121, 0.697)], 0.0035, 5)
    if not beard:
        model.add(smile, mix(skin, (0.05, 0, 0), 0.8), "head")

    rough = random.Random(7)

    def mane(p):
        """Hair everywhere but on the face, where the shell goes back under the skin."""
        way = (p - FACE).normalized()
        bare = way.y < -0.28 and way.z < 0.42 and (abs(way.x) < 0.78 or way.z < -0.1)
        low = way.z < (-0.75 if hair == "long" else -0.42)
        if bare or low:
            return FACE + (p - FACE) * 0.86
        return FACE + (p - FACE) * (1 + rough.uniform(0, 0.045))

    model.add(_skull(1.075).bent(mane), look["hair"], "head")
    if beard:

        def chin(p):
            way = (p - FACE).normalized()
            inside = way.z > -0.3 + 0.35 * smoothstep(0.55, 0.9, abs(way.x)) or way.y > 0.25
            if inside:
                return FACE + (p - FACE) * 0.84
            drop = smoothstep(0.1, -0.9, way.y) * 0.05
            return FACE + (p - FACE) * (1.08 + rough.uniform(0, 0.05)) + Vector((0, -drop * 0.6, -drop))

        model.add(_skull(1.05).bent(chin), look["hair"], "head")
        for side in (-1, 1):
            tache = tube([(side * 0.006, -0.143, 0.712), (side * 0.04, -0.138, 0.702), (side * 0.072, -0.118, 0.69)], [0.016, 0.014, 0.005], 7)
            model.add(tache, mix(linear(look["hair"]), (1, 0.7, 0.4), 0.12), "head", smooth=1)


def _lantern(model):
    """What they are all named after: a light on the back, the way a firefly carries it."""
    at = Vector((0, 0.148, 0.432))
    model.add(ball((0.038, 0.036, 0.046), 10, 8).moved(at), "#ffdf9a", "lamp", "glow")
    for z in (-0.05, 0.05):
        cap = loft([ring(at + Vector((0, 0, z + d)), r, r, 12) for d, r in ((-0.008, 0.038), (0.002, 0.044), (0.01, 0.03))])
        model.add(cap, IRON, "lamp", "metal")
    for index in range(4):
        angle = index / 4 * TAU + 0.4
        out = [at + Vector((math.cos(angle) * r, math.sin(angle) * r, z)) for z, r in ((-0.048, 0.04), (0, 0.047), (0.048, 0.04))]
        model.add(tube(out, 0.0045, 5), IRON, "lamp", "metal")
    model.add(tube([(0, 0.145, 0.49), (0, 0.135, 0.512), (0, 0.112, 0.515)], 0.006, 6), IRON, "lamp", "metal")
    model.add(box(0.075, 0.02, 0.06).moved((0, 0.1, 0.5)), LEATHER, "chest", bevel=0.008)
    for side in (-1, 1):
        strap = [(side * 0.03, 0.105, 0.5), (side * 0.062, 0.085, 0.585), (side * 0.07, 0, 0.612), (side * 0.072, -0.085, 0.56), (side * 0.085, -0.098, 0.46), (side * 0.1, -0.03, 0.43)]
        model.add(tube(strap, [(0.013, 0.006)] * 6, 6), LEATHER, _trunk, smooth=1)


# ------------------------------------------------------------------ hats and tools, role by role


def _lathe(profile, count=24, ripple=None):
    return loft([ring((0, 0, z), r, r, count, ripple) for r, z in profile])


def _lamplighter(model, look):
    """A pointed hood that droops, and a pole with a flame at its end."""
    tint = look["tint"]
    spine = [(0, -0.005, 0.825), (0, 0.0, 0.87), (0, 0.012, 0.93), (0, 0.035, 0.99), (0, 0.075, 1.04), (0, 0.125, 1.055), (0, 0.16, 1.035)]
    cone = tube(spine, [0.158, 0.136, 0.102, 0.068, 0.042, 0.024, 0.014], 20)
    follow = lambda p: {"head": smoothstep(0.96, 0.86, p.z) + 0.001, "hat": smoothstep(0.86, 0.96, p.z)}
    model.add(cone, tint, follow, smooth=1)
    brim = loft([ring((0, -0.004, z), r, r * 0.97, 24, tilt=(-5, 0, 0)) for r, z in ((0.14, 0.815), (0.162, 0.808), (0.17, 0.822), (0.16, 0.845), (0.14, 0.85))], False, False)
    model.add(brim, mix(linear(tint), linear("#7a3d12"), 0.45), "head", smooth=1)
    model.add(ball(0.022, 10, 8).moved((0, 0.168, 1.025)), "#ffe2a0", "hat", "glow")
    pole = [(-0.2, -0.035, 0.05), (-0.2, -0.035, 0.45), (-0.2, -0.033, 0.86)]
    model.add(tube(pole, [0.011, 0.0125, 0.01], 8), WOOD, "tool")
    for z in (0.3, 0.41, 0.84):
        model.add(tube([(-0.2, -0.035, z - 0.012), (-0.2, -0.035, z + 0.012)], 0.016, 8), BRASS, "tool", "metal", bevel=0.003)
    cup = _lathe([(0.008, -0.01), (0.026, 0.0), (0.033, 0.024), (0.027, 0.026)], 12).moved((-0.2, -0.033, 0.868))
    model.add(cup, BRASS, "tool", "metal")
    flame = loft([ring((0.004 * math.sin(z * 60), 0, z), r, r, 10) for r, z in ((0.012, 0), (0.026, 0.02), (0.024, 0.042), (0.012, 0.072), (0.003, 0.098))])
    model.add(flame.moved((-0.2, -0.033, 0.885)), "#ffd27a", "tool", "glow", smooth=1)


def _surveyor(model, look):
    """A wide flat hat, a spyglass, and rolled maps on the back."""
    tint = look["tint"]
    brim = loft([ring((0, 0, z), r, r * 0.96, 28, lambda a: 1 + 0.03 * math.cos(2 * a)) for r, z in ((0.125, 0.842), (0.2, 0.832), (0.232, 0.845), (0.2, 0.853), (0.125, 0.86))], False, False)
    model.add(brim.bent(lambda p: p + Vector((0, 0, 0.55 * p.x * p.x))), tint, "head", smooth=1)
    crown = _lathe([(0.132, 0.84), (0.128, 0.87), (0.118, 0.93), (0.1, 0.95), (0.05, 0.94)], 24)
    dent = lambda p: p - Vector((0, 0, 0.018 * smoothstep(0.05, 0, abs(p.x)) * smoothstep(0.92, 0.95, p.z)))
    model.add(crown.bent(dent), tint, "head", smooth=1)
    model.add(_lathe([(0.13, 0.858), (0.136, 0.862), (0.133, 0.885), (0.126, 0.887)], 24), DARK_LEATHER, "head")
    model.add(box(0.03, 0.01, 0.026).moved((0.045, -0.13, 0.873), (0, 0, 18)), BRASS, "head", "metal", bevel=0.003)
    for (at, size, tone, kind) in (
        (0.0, 0.021, BRASS, "metal"),
        (0.062, 0.026, LEATHER, "matte"),
        (0.125, 0.031, BRASS, "metal"),
    ):
        piece = tube([(-0.2, -0.02 - at, 0.335), (-0.2, -0.085 - at, 0.335)], size, 12)
        model.add(piece, tone, "tool", kind, bevel=0.004)
    model.add(ball((0.026, 0.006, 0.026), 12, 6).moved((-0.2, -0.212, 0.335)), "#bfe6ff", "tool", "metal")
    for index, (x, length, tone) in enumerate(((-0.05, 0.3, IVORY), (0.0, 0.34, "#d9c79d"), (0.045, 0.27, IVORY))):
        roll = tube([(x - length / 2 * 0.3, 0.125 + index % 2 * 0.02, 0.5 - length * 0.1), (x + length / 2 * 0.3, 0.125 + index % 2 * 0.02, 0.5 + length * 0.55)], 0.021, 10)
        model.add(roll, tone, "chest", bevel=0.003)


def _dowser(model, look):
    """A cone of woven reed, two braids, and a forked rod held in front."""
    tint = look["tint"]
    weave = lambda angle: 1 + 0.012 * math.sin(angle * 16)
    cone = loft([ring((0, 0, z), r, r, 32, weave) for r, z in ((0.245, 0.8), (0.25, 0.812), (0.19, 0.862), (0.12, 0.916), (0.055, 0.958), (0.012, 0.975))], False, True)
    under = loft([ring((0, 0, z), r, r, 32, weave) for r, z in ((0.245, 0.8), (0.18, 0.846), (0.11, 0.89))], False, True)
    reed, straw = linear(tint), mix(linear(tint), linear(IVORY), 0.45)
    bands = lambda p: straw if int(math.hypot(p.x, p.y) * 40) % 2 else reed
    model.add(cone, bands, "head")
    model.add(under.flipped(), mix(reed, (0, 0, 0), 0.5), "head")
    model.add(ball(0.018, 8, 6).moved((0, 0, 0.982)), BRASS, "head", "metal")
    for side in (-1, 1):
        knots = [(side * 0.125, -0.03, 0.7), (side * 0.14, -0.062, 0.65), (side * 0.13, -0.095, 0.595), (side * 0.118, -0.112, 0.54)]
        for index, knot in enumerate(knots):
            bone = {"head": 1 - index * 0.28, "chest": index * 0.28 + 0.001}
            model.add(ball((0.024 - index * 0.003, 0.022 - index * 0.003, 0.032), 8, 6).moved(knot), look["hair"], lambda p, b=bone: b)
        model.add(ball(0.013, 8, 6).moved((side * 0.114, -0.116, 0.508)), BRASS, "chest", "metal")
    fork = Vector((-0.2, -0.08, 0.345))
    for side in (-1, 1):
        arm = [fork + Vector(p) for p in ((side * 0.075, 0.075, -0.012), (side * 0.045, 0.03, 0.004), (0, -0.02, 0.01))]
        model.add(tube(arm, [0.009, 0.011, 0.012], 7), WOOD, "tool", smooth=1)
    model.add(tube([fork + Vector((0, -0.01, 0.01)), fork + Vector((0.004, -0.08, 0.016)), fork + Vector((-0.004, -0.16, 0.03))], [0.013, 0.011, 0.008], 7), WOOD, "tool", smooth=1)
    model.add(ball((0.014, 0.014, 0.02), 8, 6).moved(fork + Vector((-0.004, -0.165, 0.005))), "#8ff2e4", "tool")


def _timberer(model, look):
    """A flat cap, a big beard, a mallet, and a prop of timber across the back."""
    tint = look["tint"]
    crown = loft([ring((0, 0.008, z), rx, ry, 24) for rx, ry, z in ((0.14, 0.135, 0.828), (0.162, 0.158, 0.856), (0.158, 0.155, 0.886), (0.11, 0.11, 0.91), (0.04, 0.04, 0.915))], False, True)
    model.add(crown.bent(lambda p: p + Vector((0, 0, -0.18 * (p.y + 0.02)))), tint, "head", smooth=1)
    peak = loft([ring((0, -0.11, z), rx, 0.075, 20, tilt=(14, 0, 0)) for rx, z in ((0.095, 0.836), (0.112, 0.842), (0.095, 0.852))])
    model.add(peak, mix(linear(tint), (0, 0, 0), 0.35), "head")
    model.add(ball((0.014, 0.014, 0.009), 8, 5).moved((0, 0.01, 0.918)), DARK_LEATHER, "head")
    beam = box(0.62, 0.062, 0.062).moved((0, 0.135, 0.56), (0, -18, 0))
    model.add(beam, lambda p: mix(linear(WOOD), linear("#6b4a2b"), 0.5 + 0.5 * math.sin(p.x * 40)), "chest", bevel=0.008)
    for x in (-0.19, 0.19):
        model.add(box(0.03, 0.07, 0.07).moved((x * 0.95, 0.135, 0.56 + x * 0.31), (0, -18, 0)), IRON, "chest", "metal", bevel=0.004)
    model.add(tube([(-0.2, -0.03, 0.2), (-0.2, -0.032, 0.52)], [0.013, 0.012], 8), WOOD, "tool")
    model.add(box(0.072, 0.15, 0.078).moved((-0.2, -0.034, 0.545)), "#8a5f38", "tool", bevel=0.012)
    for y in (-0.095, 0.027):
        model.add(box(0.08, 0.018, 0.086).moved((-0.2, y, 0.545)), IRON, "tool", "metal", bevel=0.004)
    for index in range(3):
        stick = tube([(0.035 + index * 0.027, 0.108 - index * 0.012, 0.3), (0.035 + index * 0.027, 0.112 - index * 0.012, 0.372)], 0.0125, 8)
        model.add(stick, "#b8402f", "hips", bevel=0.003)
        model.add(tube([(0.035 + index * 0.027, 0.112 - index * 0.012, 0.372), (0.04 + index * 0.027, 0.118 - index * 0.012, 0.392)], 0.003, 5), IVORY, "hips")


def _herbalist(model, look):
    """A crown of leaves, a basket on the back with what was picked, and a sickle."""
    tint = linear(look["tint"])
    rough = random.Random(3)

    def leaf(length, width):
        loops = []
        for step in range(6):
            t = step / 5
            span = width * math.sin(math.pi * (0.12 + 0.86 * t)) + 0.002
            lift = math.sin(t * 2.2) * length * 0.16
            loops.append([Vector((math.cos(a) * span, -t * length, lift + math.sin(a) * 0.006 + abs(math.cos(a)) * span * 0.35)) for a in (i / 6 * TAU for i in range(6))])
        return loft(loops)

    for count, tilt, out, z, length in ((9, -30, 0.1, 0.845, 0.14), (8, 8, 0.07, 0.875, 0.13), (5, 42, 0.03, 0.895, 0.1)):
        for index in range(count):
            turn = index / count * 360 + tilt + rough.uniform(-8, 8)
            angle = math.radians(turn)
            at = (math.sin(angle) * out, -math.cos(angle) * out + 0.008, z)
            tone = mix(tint, linear("#4f7d2c"), rough.uniform(0, 0.6))
            model.add(leaf(length, 0.036).moved(at, (tilt, 0, turn)), tone, "head" if tilt < 30 else "hat")
    for angle in (0.5, 2.4, 4.3):
        model.add(ball(0.014, 8, 6).moved((math.sin(angle) * 0.125, -math.cos(angle) * 0.125, 0.872)), "#e8556a", "head")
    weave = lambda a: 1 + 0.03 * math.sin(a * 14)
    basket = loft([ring((0, 0.165, z), r, r * 0.72, 28, weave) for r, z in ((0.07, 0.5), (0.086, 0.545), (0.098, 0.6), (0.104, 0.645), (0.094, 0.65), (0.085, 0.6))], True, True)
    model.add(basket, lambda p: mix(linear("#a8804f"), linear("#6e4d2c"), 0.5 + 0.5 * math.sin(p.z * 260)), "chest")
    for index in range(9):
        angle = index * 2.4
        at = (math.cos(angle) * 0.05, 0.165 + math.sin(angle) * 0.035, 0.625)
        if index % 3 == 0:
            model.add(ball((0.03, 0.03, 0.022), 10, 6).moved((at[0], at[1], 0.668)), "#c9a5ff", "chest")
            model.add(tube([(at[0], at[1], 0.62), (at[0], at[1], 0.662)], 0.01, 6), IVORY, "chest")
        else:
            model.add(leaf(0.11, 0.022).moved(at, (-62, 0, math.degrees(angle))), mix(tint, linear("#3f6b2a"), rough.random()), "chest")
    model.add(tube([(-0.2, -0.03, 0.28), (-0.2, -0.032, 0.4)], 0.013, 8), WOOD, "tool")
    hook = []
    for step in range(9):
        angle = math.radians(-60 + step * 27)
        hook.append(Vector((-0.2, -0.085 - math.cos(angle) * -0.0 - math.sin(angle) * 0.062, 0.455 - math.cos(angle) * 0.062)))
    model.add(tube(hook, [(0.005, 0.014 - 0.0012 * s) for s in range(9)], 6), "#cfd8dc", "tool", "metal")


def _whistler(model, look):
    """A soft cap with a long feather, a short cape, and a horn at the hip."""
    tint = look["tint"]
    beret = loft([ring((0.012, 0.006, z), rx, ry, 24) for rx, ry, z in ((0.138, 0.134, 0.83), (0.152, 0.148, 0.842), (0.186, 0.18, 0.872), (0.17, 0.165, 0.905), (0.09, 0.09, 0.922), (0.02, 0.02, 0.918))], False, True)
    model.add(beret.bent(lambda p: p + Vector((0, 0, -0.22 * p.x))), tint, "head", smooth=1)
    model.add(_lathe([(0.138, 0.822), (0.144, 0.826), (0.144, 0.846), (0.138, 0.85)], 24), mix(linear(tint), (0, 0, 0), 0.5), "head")
    quill = [Vector(p) for p in ((-0.1, -0.03, 0.88), (-0.125, 0.02, 0.96), (-0.13, 0.09, 1.04), (-0.115, 0.18, 1.09), (-0.095, 0.26, 1.09))]
    model.add(tube(quill, [(0.006, 0.006), (0.005, 0.03), (0.005, 0.038), (0.004, 0.03), (0.002, 0.004)], 8), lambda p: mix(linear(IVORY), linear("#7fe0e8"), smoothstep(0.08, 0.24, p.y)), "hat", smooth=1)
    fold = lambda a: 1 + 0.04 * math.sin(a * 9)
    cape = loft([ring((0, 0.006, z), rx, ry, 36, fold if rx > 0.14 else None) for rx, ry, z in ((0.205, 0.165, 0.44), (0.18, 0.145, 0.5), (0.145, 0.118, 0.56), (0.108, 0.088, 0.602), (0.066, 0.06, 0.63))], False, False)

    def shoulders(p):
        lift = smoothstep(0.1, 0.19, abs(p.x)) * 0.55
        return {"chest": 1 - lift, ("arm.L" if p.x > 0 else "arm.R"): lift}

    model.add(cape, lambda p: mix(linear(tint), linear("#6d3b78"), smoothstep(0.455, 0.45, p.z) if p.z < 0.455 else 0.25), shoulders, thick=0.01)
    horn = []
    for step in range(9):
        t = step / 8
        horn.append(Vector((-0.2, -0.03 - 0.17 * math.sin(t * 1.9), 0.33 + 0.12 * (1 - math.cos(t * 1.9)))))
    model.add(tube(horn, [0.008 + 0.034 * (s / 8) ** 1.6 for s in range(9)], 12, True), lambda p: mix(linear("#6b4b36"), linear(IVORY), smoothstep(-0.02, -0.16, p.y)), "tool", smooth=1)
    for step in (1, 5):
        at = horn[step]
        model.add(ball((0.017 + step * 0.0025,) * 3, 10, 6).moved(at, scale=(1, 0.5, 1)), BRASS, "tool", "metal")


DRESS = {
    "lamplighter": _lamplighter,
    "surveyor": _surveyor,
    "dowser": _dowser,
    "timberer": _timberer,
    "herbalist": _herbalist,
    "whistler": _whistler,
}


def build(only=None):
    rig = rigs.build("explorer", BONES)
    models = []
    for role, look in ROLES.items():
        if only and role not in only:
            continue
        model = Model(role)
        _body(model, look)
        _scarf(model, look["tint"])
        _head(model, look, beard=role == "timberer", hair="long" if role in ("lamplighter", "dowser") else "short")
        if role not in ("herbalist",):
            _lantern(model)
        DRESS[role](model, look)
        body = model.join(MOST)
        bake_shade(body, strength=0.6)
        rigs.bind(body, rig)
        models.append(body)
    return rig, models

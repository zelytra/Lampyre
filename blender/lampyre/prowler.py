"""What walks in the cave: a blind shell on five stilts, with a ring of light for a mouth.

It looks towards -y. Its back is higher than the tallest hat.
"""

import math
import os
import random

import bpy
import numpy as np
from mathutils import Vector

from . import rig as rigs
from .kit import TAU, Model, linear, loft, ring, smoothstep, tube
from .paint import Each, blend, pack, picture, rough, step, unwrap
from .rig import animate, cycle
from .sculpt import Clay, ridge

SHELL = "#3a3f52"
EDGE = "#8f8ea6"
LIMB = "#2b2e3c"
BONE = "#b9ab95"
BODY = 0.84

# From the front, which is -y: two reach ahead, two hold the sides, one pushes behind.
LEGS = {"a": -38, "b": 38, "c": -108, "d": 108, "e": 180}


def _around(angle, out, z):
    a = math.radians(angle)
    return Vector((math.sin(a) * out, -math.cos(a) * out, z))


def _joints(angle):
    far = 0.06 if abs(angle) > 90 else 0
    return [
        _around(angle, 0.17, BODY - 0.03),
        _around(angle, 0.44 + far, BODY + 0.24),
        _around(angle, 0.66 + far, 0.34),
        _around(angle, 0.74 + far, 0.0),
    ]


BONES = {
    "root": (None, (0, 0, 0), (0, 0, 0.15)),
    "body": ("root", (0, 0, BODY - 0.05), (0, 0, BODY + 0.15)),
    "maw": ("body", (0, -0.26, BODY - 0.07), (0, -0.38, BODY - 0.12)),
    "mid": ("body", (0, 0.1, BODY), (0, 0.24, BODY)),
    "rear": ("mid", (0, 0.24, BODY), (0, 0.42, BODY - 0.03)),
    "feeler.L": ("maw", (0.07, -0.36, BODY - 0.17), (0.1, -0.44, BODY - 0.36)),
    "feeler.R": ("maw", (-0.07, -0.36, BODY - 0.17), (-0.1, -0.44, BODY - 0.36)),
}
for _name, _angle in LEGS.items():
    _hip, _knee, _ankle, _foot = _joints(_angle)
    BONES["thigh." + _name] = ("body", _hip, _knee)
    BONES["shank." + _name] = ("thigh." + _name, _knee, _ankle)
    BONES["claw." + _name] = ("shank." + _name, _ankle, _foot)


def _chitin(dark, pale, seed, scale=9.0):
    """Old shell, damp and stained: pale where it has rubbed against the rock."""
    low, high, stain = (np.array(linear(c), np.float32) for c in (dark, pale, "#1d2b38"))

    def tone(p):
        cloud, grit = rough(p, scale, seed, 4), rough(p, scale * 6, seed + 1, 2)
        color = np.tile(low, (len(p), 1)) * (1 + 0.5 * cloud + 0.22 * grit)[:, None]
        color = blend(color, stain, step(0.1, 0.6, rough(p, scale * 0.5, seed + 2, 3)) * 0.6)
        return np.maximum(blend(color, high, step(0.35, 0.8, cloud) * 0.45), 0)

    return tone


def _trunk(model):
    """One body, melted together: a hunched back in rings, and the sockets of five legs."""
    clay = Clay((-0.42, -0.46, BODY - 0.24), (0.42, 0.66, BODY + 0.3), 0.0125)
    clay.add(clay.egg((0, -0.06, BODY + 0.03), (0.25, 0.25, 0.13)), 0.02)
    clay.add(clay.egg((0, 0.17, BODY + 0.06), (0.235, 0.22, 0.155)), 0.05)
    clay.add(clay.egg((0, 0.39, BODY + 0.0), (0.16, 0.2, 0.105)), 0.05)
    clay.add(clay.limb((0, -0.15, BODY - 0.01), (0, -0.3, BODY - 0.088), 0.135, 0.112), 0.05)
    for angle in LEGS.values():
        hip = _joints(angle)[0]
        clay.add(clay.limb((0, 0, BODY + 0.0), tuple(hip + (hip - Vector((0, 0, hip.z))) * 0.35), 0.06, 0.066), 0.05)
    over = np.clip((clay.z - BODY + 0.01) / 0.05, 0, 1)
    # Rings that slide under each other, a keel, and the sores of a life in the dark.
    rings = ridge(np.sin((clay.y + 0.35 * np.abs(clay.x) ** 1.4) * 52))
    clay.swell(rings * 0.0085 * over + 0.02 * np.exp(-((clay.x / 0.035) ** 2)) * over)
    clay.swell(clay.noise(34, 5) * 0.005 + clay.noise(80, 6) * 0.003)
    thing = clay.mesh("trunk", 3400)
    points = np.array([v.co for v in thing.data.vertices], np.float32)
    faces = [tuple(p.vertices) for p in thing.data.polygons]
    bpy.data.objects.remove(thing)

    def ties(p):
        x, y, z = p
        ahead, mid, rear = smoothstep(-0.2, -0.28, y), smoothstep(0.04, 0.16, y), smoothstep(0.24, 0.36, y)
        return {k: w for k, w in {"maw": ahead, "body": (1 - ahead) * (1 - mid), "mid": mid * (1 - rear), "rear": rear}.items() if w > 0.01}

    shell, belly = _chitin(SHELL, EDGE, 3), _chitin("#4a2b33", "#8d5a5e", 9, 14)

    def tone(p):
        fold = np.sin((p[:, 1] + 0.35 * np.abs(p[:, 0]) ** 1.4) * 52)
        color = blend(shell(p), (0.004, 0.005, 0.008), step(-0.45, -0.95, fold) * step(-0.02, 0.03, p[:, 2] - BODY) * 0.8)
        color = blend(color, np.array(linear(EDGE)), step(0.75, 1.0, fold) * step(0.0, 0.06, p[:, 2] - BODY) * 0.35)
        return blend(color, belly(p), step(0.0, -0.06, p[:, 2] - BODY))

    model.take(points, faces, clay.slope(points), Each(tone), [ties(p) for p in points], "shell", 1.3)
    return clay


def build(pictures=None):
    """The rig and the creature. `pictures` is where its skin gets drawn."""
    rig = rigs.build("stilts", BONES)
    model = Model("prowler", drawn=True)
    shaken = random.Random(11)
    clay = _trunk(model)
    bone = Each(_chitin(BONE, "#efe6d2", 21, 30))

    def top(x, y):
        """Where the back is, above a place."""
        for z in np.arange(BODY + 0.28, BODY - 0.1, -0.004):
            if clay._at((np.array([[x, y, z]], np.float32) - clay.low) / clay.grain)[0] < 0:
                return z
        return BODY

    for y, across, tie in ((-0.16, 0.09, "body"), (-0.05, 0.13, "body"), (0.06, 0.12, "body"), (0.17, 0.13, "mid"), (0.27, 0.1, "mid"), (0.38, 0.07, "rear"), (0.47, 0.045, "rear")):
        for x in (-across, 0, across):
            # Spines, longer along the keel, all swept back.
            at = Vector((x + shaken.uniform(-0.012, 0.012), y + shaken.uniform(-0.012, 0.012), 0))
            at.z = top(at.x, at.y) - 0.008
            long = shaken.uniform(0.05, 0.085) * (1.35 if x == 0 else 0.8)
            tip = at + Vector((x * 0.35, long * 0.75, long))
            model.add(tube([at, at.lerp(tip, 0.5) + Vector((0, -0.008, 0.008)), tip], [0.013, 0.0085, 0.0012], 6), bone, tie, "shell", detail=0.6)

    # The mouth: a lip, a ring of light within, and teeth that point to the middle.
    at = Vector((0, -0.335, BODY - 0.1))
    tilt = (62, 0, 0)

    def hoop(radius, thick, squash=1.0, count=22, wave=0.0):
        loops = []
        for index in range(count + 1):
            a = index / count * TAU
            mid = Vector((math.cos(a), math.sin(a), 0))
            fat = thick * (1 + wave * math.cos(a * 11))
            loops.append([mid * (radius + math.cos(b) * fat) + Vector((0, 0, math.sin(b) * fat * squash)) for b in (i / 8 * TAU for i in range(8))])
        return loft(loops, False, False).moved(at, tilt)

    model.add(hoop(0.122, 0.032, 1.3, 33, 0.16), Each(_chitin("#6a3038", "#b0686a", 31, 26)), "maw", "shell")
    model.add(hoop(0.09, 0.0135), "#ffd9c8", "maw", "ember")
    throat = loft([ring((0, 0, z), r, r, 18) for r, z in ((0.108, 0.0), (0.085, -0.03), (0.04, -0.05))], False, True)
    model.add(throat.moved(at, tilt), "#1a0a0c", "maw")
    for row, (count, out, long) in enumerate(((13, 0.114, 0.6), (9, 0.1, 0.5))):
        for index in range(count):
            a = (index + row * 0.5) / count * TAU
            base = Vector((math.cos(a) * out, math.sin(a) * out, 0.02 - row * 0.014))
            tooth = tube([base, base * 0.8 + Vector((0, 0, 0.026)), base * long + Vector((0, 0, 0.014))], [0.011, 0.007, 0.0012], 5)
            model.add(tooth.moved(at, tilt), bone, "maw", "shell", detail=0.5)
    for side, sign in ((".L", 1), (".R", -1)):
        path = [(0.07 * sign, -0.37, BODY - 0.17), (0.095 * sign, -0.41, BODY - 0.27), (0.1 * sign, -0.43, BODY - 0.38), (0.085 * sign, -0.415, BODY - 0.48)]
        model.add(tube(path, [0.015, 0.011, 0.008, 0.003], 7), Each(_chitin("#6b5048", BONE, 41, 30)), "feeler" + side, "shell", smooth=1)

    limb, claw = Each(_chitin(LIMB, EDGE, 51, 16)), Each(_chitin("#5a5148", BONE, 61, 24))
    for name, angle in LEGS.items():
        hip, knee, ankle, foot = _joints(angle)
        out = _around(angle, 1, 0).normalized()
        arch = Vector((0, 0, 0.022))
        thigh = [hip, hip.lerp(knee, 0.18) + arch, hip.lerp(knee, 0.45) + arch * 1.4, hip.lerp(knee, 0.8) + arch * 0.6, hip.lerp(knee, 0.93), knee]
        model.add(tube(thigh, [0.045, 0.057, 0.06, 0.04, 0.027, 0.034], 10), limb, "thigh." + name, "shell")
        bow = (ankle - hip).normalized() * 0.026
        shank = [knee, knee.lerp(ankle, 0.08), knee.lerp(ankle, 0.3) + bow, knee.lerp(ankle, 0.72) + bow, knee.lerp(ankle, 0.94), ankle]
        model.add(tube(shank, [0.036, 0.027, 0.038, 0.025, 0.016, 0.02], 10), limb, "shank." + name, "shell")
        for spur in (0.2, 0.34, 0.48, 0.62, 0.76):
            base = knee.lerp(ankle, spur) + bow
            aside = Vector((-out.y, out.x, 0)) * shaken.choice((-1, 1)) * 0.02
            tip = base + out * shaken.uniform(0.045, 0.065) + aside + Vector((0, 0, -0.028))
            model.add(tube([base, tip], [0.009, 0.001], 5), bone, "shank." + name, "shell", detail=0.5)
        # Bristles feel the air for it.
        for _ in range(5):
            base = hip.lerp(knee, shaken.uniform(0.25, 0.9)) + arch
            tip = base + Vector((shaken.uniform(-0.04, 0.04), shaken.uniform(-0.04, 0.04), 0.085))
            model.add(tube([base, tip], [0.003, 0.0008], 3, False), LIMB, "thigh." + name, detail=0.3)
        model.add(tube([ankle, ankle.lerp(foot, 0.5) + bow * 0.5, foot], [0.022, 0.016, 0.002], 8), claw, "claw." + name, "shell")
    unwrap(model.pieces, model.details)
    body = model.join()
    pack(body)
    picture(body, model.tones, os.path.join(pictures, "prowler-skin.webp"))
    rigs.bind(body, rig)
    return rig, body


def _legs(pose):
    """`pose` gives for each leg how far it swings, lifts and folds."""
    moves = {}
    for index, (name, angle) in enumerate(LEGS.items()):
        swing, lift, fold = pose(index, angle)
        a = math.radians(angle)
        across = Vector((math.cos(a), math.sin(a), 0))
        moves["thigh." + name] = {"about": [(across, -lift), (Vector((0, 0, 1)), swing)]}
        moves["shank." + name] = {"about": [(across, fold)]}
        moves["claw." + name] = {"about": [(across, -fold * 0.4 + lift * 0.3)]}
    return moves


def _wave(t, turns=1, shift=0.0):
    return math.sin((t * turns + shift) * TAU)


def _idle(t):
    breath = _wave(t, 2)
    tap = max(0.0, _wave(t, 3)) if 0.33 < t < 0.67 else 0
    return {
        "body": {"at": (0, 0, breath * 0.014), "turn": (breath * 1.5, _wave(t) * 2, _wave(t) * 4)},
        "maw": {"turn": (breath * 4 - 4, 0, _wave(t, 1, 0.1) * 16), "size": 1 + breath * 0.05},
        "mid": (-breath * 2, 0, 0),
        "rear": (-breath * 4, 0, 0),
        "feeler.L": (_wave(t, 3) * 14, _wave(t, 2) * 8, 0),
        "feeler.R": (_wave(t, 3, 0.3) * 14, _wave(t, 2, 0.2) * 8, 0),
        **_legs(lambda index, _: (0, tap * 12 if index == 1 else breath * 1.2, tap * -6 if index == 1 else breath * 1.6)),
    }


def _walk(t):
    def step(index, angle):
        phase = (t + index * 0.4) % 1
        stroke = math.cos(phase * TAU)
        # Legs on the sides swing around the body; those ahead and behind stretch.
        side = math.sin(math.radians(angle))
        up = max(0.0, -math.sin(phase * TAU))
        ahead = math.cos(math.radians(angle))
        return (-stroke * 17 * (1 if side > 0 else -1) * abs(side), up * 22 + stroke * 7 * ahead, -up * 12 - stroke * 10 * ahead)

    return {
        "body": {"at": (_wave(t) * 0.012, 0, _wave(t, 2) * 0.02), "turn": (5 + _wave(t, 2) * 2, _wave(t) * 4, _wave(t) * 3)},
        "maw": {"turn": (-8 + _wave(t, 2) * 5, 0, -_wave(t) * 8)},
        "rear": (_wave(t, 2) * 7, 0, -_wave(t) * 6),
        "feeler.L": (-18 + _wave(t, 2) * 16, 0, 0),
        "feeler.R": (-18 - _wave(t, 2) * 16, 0, 0),
        **_legs(step),
    }


def _dazed(t):
    reel = _wave(t)
    return {
        "body": {"at": (reel * 0.04, 0, -0.24 + _wave(t, 2) * 0.012), "turn": (10 + _wave(t, 1, 0.25) * 6, reel * 11, reel * 7)},
        "maw": {"turn": (26, reel * 10, 0), "size": 0.86},
        "mid": (6, 0, reel * 6),
        "rear": (12, 0, reel * 10),
        "feeler.L": (20, reel * 24, 0),
        "feeler.R": (20, reel * 24, 0),
        **_legs(lambda index, _: (reel * 4, 21 + _wave(t, 1, index * 0.2) * 3, 6)),
    }


def _buried(deep, curl):
    """Legs gathered over the body, as it fits through its hole."""
    return {"root": {"at": (0, 0, deep)}, "maw": (24, 0, 0), **_legs(lambda index, _: (0, 34 * curl, 74 * curl))}


REAR_UP = {
    "body": {"at": (0, 0.14, 0.12), "turn": (-34, 0, 0)},
    "maw": {"turn": (-22, 0, 0), "size": 1.3},
    "rear": (26, 0, 0),
    "feeler.L": (-50, 20, 0),
    "feeler.R": (-50, -20, 0),
    **_legs(lambda index, angle: (0, 46 if abs(angle) < 90 else -4, -30 if abs(angle) < 90 else 4)),
}
SLAM = {
    "body": {"at": (0, -0.2, -0.34), "turn": (40, 0, 0)},
    "maw": {"turn": (26, 0, 0), "size": 1.42},
    "rear": (-20, 0, 0),
    "feeler.L": (40, 30, 0),
    "feeler.R": (40, -30, 0),
    **_legs(lambda index, angle: (0, 26, 10 if abs(angle) < 90 else 2)),
}


def animate_all(rig):
    animate(rig, "Idle", cycle(96, 24, _idle), loops=True)
    animate(rig, "Walk", cycle(24, 12, _walk), loops=True)
    animate(rig, "Dazed", cycle(72, 12, _dazed), loops=True)
    animate(rig, "Strike", {1: _idle(0), 9: REAR_UP, 13: REAR_UP, 17: SLAM, 23: SLAM, 36: _idle(0)})
    animate(rig, "Emerge", {1: _buried(-1.35, 1), 10: _buried(-0.62, 1), 17: _buried(-0.5, 0.7), 26: {**_idle(0), "body": {"at": (0, 0, 0.1), "turn": (-14, 0, 0)}}, 34: {**_idle(0), "body": {"at": (0, 0, -0.07)}}, 40: _idle(0)})
    animate(rig, "Leave", {1: _idle(0), 8: {**_idle(0), "body": {"at": (0, 0, -0.16)}}, 16: _buried(-0.5, 0.8), 26: _buried(-1.35, 1)})

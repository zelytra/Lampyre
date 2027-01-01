"""What walks in the pit: a blind shell on five stilts, with a ring of light for a mouth.

It looks towards -y. Its back is higher than the tallest hat.
"""

import math
import random

from mathutils import Vector

from . import rig as rigs
from .kit import TAU, Model, ball, bake_shade, linear, loft, mix, ring, smoothstep, tube
from .rig import animate, cycle

MOST = 7000
SHELL = "#4a4560"
EDGE = "#9a86a8"
LIMB = "#37333f"
BONE = "#cdbfae"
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


def _plate(model, rough, at, size, bone, lift, count=26):
    """One overlapping plate of the shell: ridged on top, sharp at the edge, hollow below."""

    def ridged(angle):
        return 1 + 0.035 * math.cos(angle * 7) + 0.02 * math.sin(angle * 13 + at[1] * 9)

    rx, ry, rz = size
    loops = []
    for level in range(9):
        t = level / 8
        out = math.cos(t * math.pi / 2) ** 0.72
        z = math.sin(t * math.pi / 2) * rz
        loops.append(ring((at[0], at[1] + t * lift, at[2] + z), max(out, 0.03) * rx, max(out, 0.03) * ry, count, ridged))
    under = [ring((at[0], at[1], at[2] - 0.012), rx * k, ry * k, count, ridged) for k in (0.55, 0.96)]
    shell = loft([*under, *loops], True, True)
    shell = shell.bent(lambda p: p + Vector((0, 0, rough.uniform(-0.004, 0.006))))
    dark, pale = linear(SHELL), linear(EDGE)

    def tone(p):
        edge = smoothstep(0.05, 0.0, abs(p.z - at[2])) if p.z > at[2] - 0.006 else 0
        groove = 0.5 + 0.5 * math.cos(math.atan2(p.y - at[1], p.x - at[0]) * 7)
        return mix(mix(dark, (0, 0, 0), 0.35 * (1 - groove)), pale, edge * 0.8)

    model.add(shell, tone, bone, "shell", sharp=50)
    for index in range(7):
        angle = index / 7 * TAU + 0.2
        where = Vector((at[0] + math.cos(angle) * rx * 0.6, at[1] + math.sin(angle) * ry * 0.6 + lift * 0.4, at[2] + rz * 0.72))
        height = rough.uniform(0.03, 0.07)
        lean = Vector((math.cos(angle) * 0.02, 0.035, height))
        model.add(tube([where, where + lean * 0.6, where + lean], [0.014, 0.009, 0.002], 6), BONE, bone)


def build():
    rig = rigs.build("stilts", BONES)
    model = Model("prowler")
    rough = random.Random(11)
    belly = ball((0.25, 0.33, 0.12), 18, 10).moved((0, 0.03, BODY - 0.05))
    model.add(belly, lambda p: mix(linear("#6b4f5c"), linear(LIMB), smoothstep(-0.02, 0.08, p.z - BODY + 0.06)), "body")
    _plate(model, rough, (0, 0.33, BODY - 0.03), (0.2, 0.19, 0.11), "rear", 0.08)
    _plate(model, rough, (0, 0.17, BODY - 0.005), (0.27, 0.23, 0.15), "mid", 0.07)
    _plate(model, rough, (0, -0.05, BODY + 0.005), (0.34, 0.31, 0.2), "body", 0.06)
    # Light leaks from under the shell.
    for y, rx, ry, bone in ((-0.05, 0.245, 0.225, "body"), (0.17, 0.2, 0.17, "mid")):
        seam = [Vector((math.cos(a) * rx, y + math.sin(a) * ry, BODY - 0.022)) for a in (i / 28 * TAU for i in range(29))]
        model.add(tube(seam, 0.009, 5, False), "#ffb59a", bone, "ember")

    # The mouth: a lip, a ring of light within, and teeth that point to the middle.
    at = Vector((0, -0.335, BODY - 0.1))
    tilt = (62, 0, 0)

    def hoop(radius, thick, squash=1.0, count=24):
        loops = []
        for index in range(count + 1):
            a = index / count * TAU
            mid = Vector((math.cos(a), math.sin(a), 0))
            loops.append([mid * (radius + math.cos(b) * thick) + Vector((0, 0, math.sin(b) * thick * squash)) for b in (i / 8 * TAU for i in range(8))])
        return loft(loops, False, False).moved(at, tilt)

    model.add(hoop(0.125, 0.034, 1.3), lambda p: mix(linear(LIMB), linear(EDGE), 0.25), "maw", "shell")
    model.add(hoop(0.094, 0.0155), "#ffd9c8", "maw", "ember")
    throat = loft([ring((0, 0, z), r, r, 18) for r, z in ((0.108, 0.0), (0.085, -0.03), (0.04, -0.05))], False, True)
    model.add(throat.moved(at, tilt), "#1a1014", "maw")
    for index in range(11):
        a = index / 11 * TAU
        base = Vector((math.cos(a) * 0.112, math.sin(a) * 0.112, 0.02))
        tooth = tube([base, base * 0.8 + Vector((0, 0, 0.024)), base * 0.56 + Vector((0, 0, 0.016))], [0.014, 0.009, 0.0015], 5)
        model.add(tooth.moved(at, tilt), BONE, "maw")
    neck = tube([(0, -0.2, BODY - 0.055), (0, -0.245, BODY - 0.07), (0, -0.285, BODY - 0.082)], [0.13, 0.125, 0.11], 16)
    model.add(neck, LIMB, lambda p: {"body": smoothstep(-0.28, -0.2, p.y) + 0.01, "maw": smoothstep(-0.2, -0.28, p.y)})
    for side, sign in ((".L", 1), (".R", -1)):
        path = [(0.07 * sign, -0.37, BODY - 0.17), (0.095 * sign, -0.41, BODY - 0.27), (0.1 * sign, -0.43, BODY - 0.38), (0.085 * sign, -0.415, BODY - 0.48)]
        model.add(tube(path, [0.015, 0.011, 0.008, 0.003], 7), lambda p: mix(linear(BONE), linear(LIMB), smoothstep(0.35, 0.7, p.z)), "feeler" + side, smooth=1)

    for name, angle in LEGS.items():
        hip, knee, ankle, foot = _joints(angle)
        thigh = tube([hip, hip.lerp(knee, 0.35), hip.lerp(knee, 0.8), knee], [0.05, 0.056, 0.035, 0.03], 9)
        model.add(thigh, LIMB, "thigh." + name, "shell", smooth=1)
        model.add(ball(0.042, 10, 7).moved(knee), mix(linear(LIMB), linear(EDGE), 0.5), "shank." + name, "shell")
        bow = (ankle - hip).normalized() * 0.02
        shank = tube([knee, knee.lerp(ankle, 0.3) + bow, knee.lerp(ankle, 0.75) + bow, ankle], [0.032, 0.036, 0.024, 0.019], 9)
        model.add(shank, lambda p, k=knee.z: mix(linear(LIMB), linear(EDGE), smoothstep(k, 0.3, p.z) * 0.45), "shank." + name, "shell", smooth=1)
        for step in (0.25, 0.45, 0.65):
            base = knee.lerp(ankle, step) + bow
            out = _around(angle, 1, 0).normalized()
            model.add(tube([base, base + out * 0.045 + Vector((0, 0, 0.03))], [0.01, 0.0015], 5), BONE, "shank." + name)
        model.add(ball(0.025, 8, 6).moved(ankle), mix(linear(LIMB), linear(EDGE), 0.6), "claw." + name, "shell")
        model.add(tube([ankle, ankle.lerp(foot, 0.5), foot], [0.021, 0.015, 0.003], 7), lambda p: mix(linear(BONE), linear(LIMB), smoothstep(0.05, 0.3, p.z)), "claw." + name)
    body = model.join(MOST)
    bake_shade(body, strength=0.6)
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

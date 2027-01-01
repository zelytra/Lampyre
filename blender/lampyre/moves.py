"""What the cavers do. Angles are in degrees: see `rig`. They look towards -y.

A limb that hangs goes forward with a negative x; a trunk leans forward with a positive one. Feet
are planted where they stand, so that no one slides while the body moves over them.
"""

import math

from .kit import TAU, smoothstep
from .rig import animate, cycle, over

FEET = {".L": ((0.078, -0.012, 0.052), 0, 10), ".R": ((-0.074, 0.044, 0.052), 0, -14)}
# One works with both hands: what the right one held goes back to the belt.
AWAY = {"size": 0.02}

STAND = {
    "hips": {"at": (0, 0.012, -0.006)},
    "arm.L": (4, 1, 0),
    "arm.R": (4, -1, 0),
    "fore.L": (-20, 0, -6),
    "fore.R": (-22, 0, 6),
    "tool": (32, 0, 0),
    "plant": FEET,
}


def _wave(t, turns=1, shift=0.0):
    return math.sin((t * turns + shift) * TAU)


def _idle(t):
    """Breathes, shifts from a leg to the other, lights one side then the other."""
    breath, sway = _wave(t, 3), _wave(t)
    look = smoothstep(0.08, 0.2, t) * 26 - smoothstep(0.42, 0.58, t) * 50 + smoothstep(0.84, 0.97, t) * 24
    return over(
        STAND,
        hips={"at": (sway * 0.014, 0.012, -0.007 - abs(sway) * 0.003), "turn": (1, sway * 2.5, look * 0.08)},
        spine=(breath * 0.6, -sway * 2, look * 0.06),
        chest=(2 - breath * 1.3, -sway * 1.2, look * 0.14),
        neck=(4, 0, look * 0.3),
        head=(-2 + _wave(t, 2, 0.1) * 2, sway * 1.5, look * 0.55),
        arm__L=(4 + breath * 1.4, 1 - breath * 0.8 + sway * 1.5, 0),
        arm__R=(4 + breath * 1.4, -1 + breath * 0.8 + sway * 1.5, 0),
        gear__L=(0, sway * 3, 0),
        gear__R=(0, sway * 3, 0),
    )


def _run(t):
    """Jogs over rough ground: loaded, leaning, the feet lifted over the stones."""

    def foot(phase, x, out):
        u = phase % 1
        if u < 0.38:
            # On the ground, going back under the body.
            k = u / 0.38
            return ((x, -0.15 + 0.33 * k, 0.052 + 0.045 * smoothstep(0.6, 1, k)), -10 * (1 - smoothstep(0, 0.25, k)) + 38 * smoothstep(0.6, 1, k), out)
        k = (u - 0.38) / 0.62
        lift = math.sin(k * math.pi) ** 0.8
        return ((x, 0.18 - 0.33 * smoothstep(0, 1, k), 0.06 + 0.15 * lift * (1 - 0.35 * k)), 52 * (1 - smoothstep(0.05, 0.75, k)) - 10 * smoothstep(0.7, 1, k), out)

    swing = math.cos((t - 0.02) * TAU)
    beat = math.cos((t * 2 - 0.38) * TAU)
    return {
        "hips": {"at": (_wave(t, 1, 0.08) * 0.01, 0.0, -0.032 - beat * 0.016), "turn": (11, _wave(t) * 3, swing * 7)},
        "spine": (4, 0, -swing * 5),
        "chest": (5, 0, -swing * 9),
        "neck": (-6, 0, swing * 4),
        "head": (-9 + beat * 2, 0, swing * 4),
        "arm.L": (swing * 34 + 4, -3, 0),
        "arm.R": (-swing * 34 + 4, 3, 0),
        "fore.L": (-62 + swing * 16, 0, -16),
        "fore.R": (-62 - swing * 16, 0, 16),
        "pack": (beat * 3, 0, swing * 2),
        "gear.L": (-swing * 10 + beat * 6, -4, 0),
        "gear.R": (swing * 10 + beat * 6, 4, 0),
        "tool": (28, 0, 0),
        "plant": {".L": foot(t, 0.05, 4), ".R": foot(t + 0.5, -0.05, -4)},
    }


def _climb(t):
    """Up a rope, hand over hand, the soles flat against the rock. Played backwards, down it."""

    def hand(phase, x):
        u = phase % 1
        if u < 0.62:
            # It holds, and the body goes up past it.
            return (x, -0.08, 1.08 - 0.34 * u / 0.62)
        k = (u - 0.62) / 0.38
        return (x, -0.08 - 0.02 * math.sin(k * math.pi), 0.74 + 0.34 * smoothstep(0, 1, k))

    def foot(phase, x, out):
        u = phase % 1
        if u < 0.62:
            return ((x, -0.085, 0.36 - 0.28 * u / 0.62), -62, out)
        k = (u - 0.62) / 0.38
        return ((x, -0.085 + 0.07 * math.sin(k * math.pi), 0.08 + 0.28 * smoothstep(0, 1, k)), -62 + 40 * math.sin(k * math.pi), out)

    sway = _wave(t)
    return {
        "hips": {"at": (sway * 0.012, 0.15, -0.05 + 0.014 * _wave(t, 2)), "turn": (4, sway * 4, sway * 5)},
        "spine": (4, -sway * 3, 0),
        "chest": (2, 0, -sway * 5),
        "neck": (-12, 0, 0),
        "head": (-20, 0, sway * 4),
        "plant": {".L": foot(t + 0.5, 0.085, 16), ".R": foot(t, -0.085, -16)},
        "grasp": {".L": hand(t, 0.02), ".R": hand(t + 0.5, -0.02)},
        "tool": AWAY,
    }


def _sidle(t):
    """Sideways between two walls, the back and both hands against one of them: to their left."""

    def reach(phase, far, close):
        """Something that holds while the body goes past it, then is carried ahead: how far, and how high."""
        u = phase % 1
        if u < 0.6:
            return far + (close - far) * u / 0.6, 0.0
        k = (u - 0.6) / 0.4
        return close + (far - close) * smoothstep(0, 1, k), math.sin(k * math.pi)

    def foot(phase, far, close, out):
        x, lift = reach(phase, far, close)
        return ((x, 0.01 - 0.02 * lift, 0.052 + 0.05 * lift), 14 * lift, out)

    def hand(phase, far, close, high):
        x, lift = reach(phase, far, close)
        return (x, 0.05 - 0.05 * lift, high)

    beat = _wave(t, 1, 0.1)
    return {
        "hips": {"at": (0.012 * beat, 0.02, -0.03 - 0.01 * _wave(t, 2)), "turn": (-4, beat * 2, 0)},
        "spine": (-3, -beat * 2, 0),
        "chest": (-4, -beat * 2, 0),
        "neck": (4, 0, 6),
        "head": (10, beat * 3, 10 + beat * 8),
        "plant": {".L": foot(t, 0.26, 0.03, 22), ".R": foot(t + 0.5, -0.03, -0.26, -18)},
        "grasp": {".L": hand(t + 0.25, 0.47, 0.29, 0.78), ".R": hand(t + 0.75, -0.26, -0.44, 0.7)},
        "tool": AWAY,
    }


def _slip(t):
    """On the back, feet first, both arms looking for something to hold."""
    shake, beat = _wave(t, 2), _wave(t)
    return {
        "hips": {"at": (beat * 0.012, 0.1, -0.435), "turn": (-46, beat * 5, beat * 4)},
        "spine": (8, 0, 0),
        "chest": (10, -beat * 5, 0),
        "neck": (14, 0, 0),
        "head": (16, beat * 5, 0),
        "arm.L": (-104 + shake * 16, 34, 0),
        "arm.R": (-104 - shake * 16, -34, 0),
        "fore.L": (-34 - shake * 12, 0, 0),
        "fore.R": (-34 + shake * 12, 0, 0),
        "tool": AWAY,
        "plant": {".L": ((0.1, -0.33, 0.07 + 0.03 * shake), -34, 14), ".R": ((-0.1, -0.37, 0.055 - 0.03 * shake), -30, -14)},
    }


LOW = {
    "hips": {"at": (0, 0.075, -0.262), "turn": (22, 0, 0)},
    "spine": (18, 0, 0),
    "chest": (16, 0, 0),
    "neck": (-14, 0, 0),
    "head": (-20, 0, 0),
    "arm.L": (-40, -6, 0),
    "arm.R": (-34, 8, 0),
    "fore.L": (-50, 0, -30),
    "fore.R": (-46, 0, 24),
    "tool": (30, 0, 0),
    "plant": {".L": ((0.085, -0.06, 0.052), 0, 16), ".R": ((-0.08, 0.075, 0.075), 30, -14)},
}


def _hidden(t):
    """Crouched, lamp out, a hand on the ground, an eye over the rock."""
    breath, peek = _wave(t, 3), _wave(t)
    return over(
        LOW,
        chest=(16 + breath * 1.2, 0, peek * 3),
        neck=(-14 - max(0, peek) * 4, 0, peek * 10),
        head=(-18 - max(0, peek) * 7, 0, peek * 20),
        grasp={".L": (0.13, -0.215, 0.075)},
    )


def _swim(t):
    """Chest deep, arms opening the water."""
    push = (1 - math.cos(t * TAU)) / 2
    roll = _wave(t)
    return {
        "root": {"at": (0, 0, -0.2 + roll * 0.01)},
        "hips": (14, 0, roll * 4),
        "spine": (6, 0, 0),
        "chest": (8, 0, -roll * 4),
        "neck": (-12, 0, 0),
        "head": (-12, 0, 0),
        "arm.L": (-76 + push * 22, 6 - push * 58, 0),
        "arm.R": (-76 + push * 22, -6 + push * 58, 0),
        "fore.L": (-24, 0, -30 + push * 36),
        "fore.R": (-24, 0, 30 - push * 36),
        "leg.L": (-8 + roll * 26, 0, 0),
        "leg.R": (-8 - roll * 26, 0, 0),
        "shin.L": (24 + _wave(t, 1, 0.25) * 18, 0, 0),
        "shin.R": (24 - _wave(t, 1, 0.25) * 18, 0, 0),
        "foot.L": (24, 0, 0),
        "foot.R": (24, 0, 0),
        "tool": (80, 0, 0),
        "gear.L": (-20, 0, 0),
        "gear.R": (-20, 0, 0),
    }


# On the side of the pack, half turned to the sky: the helmet lights the ground.
LYING = {
    "hips": {"at": (0, 0.1, -0.372), "turn": (-76, 14, 0)},
    "spine": (4, 0, 6),
    "chest": (6, 0, 8),
    "neck": (10, 0, 14),
    "head": (8, 6, 24),
    "arm.R": (22, 50, 0),
    "fore.R": (-16, 0, 0),
    "grasp": {".L": (-0.005, 0.15, 0.315)},
    "leg.L": (-34, -8, 0),
    "leg.R": (-4, 10, 0),
    "shin.L": (58, 0, 0),
    "shin.R": (14, 0, 0),
    "foot.L": (16, 0, 0),
    "foot.R": (24, 0, 0),
    "tool": (20, 30, 0),
    "pack": {"size": (1, 0.72, 1)},
}


def _down(t):
    """Out of breath, still breathing."""
    breath = _wave(t)
    return over(LYING, spine=(4 - breath * 1.4, 0, 6), chest=(6 - breath * 2.2, 0, 8), head=(8 + breath * 1.5, 6, 24 + breath * 2), grasp={".L": (-0.005, 0.15, 0.315 + breath * 0.004)})


def _taken(t):
    """Dragged away into the dark, clawing at the air."""
    beat = _wave(t, 2)
    return {
        "hips": {"at": (beat * 0.014, 0, 0), "turn": (-14, beat * 9, beat * 12)},
        "spine": (-8, 0, 0),
        "chest": (-12, beat * -7, 0),
        "neck": (-10, 0, 0),
        "head": (-16, beat * 10, 0),
        "arm.L": (-150 + beat * 16, 20, 0),
        "arm.R": (-150 - beat * 16, -20, 0),
        "fore.L": (-18 - beat * 20, 0, 0),
        "fore.R": (-18 + beat * 20, 0, 0),
        "leg.L": (-8 + beat * 24, -8, 0),
        "leg.R": (-8 - beat * 24, 8, 0),
        "shin.L": (40 - beat * 14, 0, 0),
        "shin.R": (40 + beat * 14, 0, 0),
        "foot.L": (26, 0, 0),
        "foot.R": (26, 0, 0),
        "tool": AWAY,
    }


def _cheer(t):
    """Out in the open: both fists to the sky."""
    up = smoothstep(0, 1, (_wave(t, 2) + 1) / 2)
    sway = _wave(t)
    return over(
        STAND,
        hips={"at": (sway * 0.015, 0.01, -0.03 + up * 0.026), "turn": (-3, 0, sway * 5)},
        spine=(-5, 0, 0),
        chest=(-8, 0, sway * 5),
        neck=(-8, 0, 0),
        head=(-12, sway * 4, 0),
        arm__L=(-148 - up * 16, 8 + sway * 5, 0),
        arm__R=(-148 - up * 16, -8 + sway * 5, 0),
        fore__L=(-44 + up * 34, 0, -8),
        fore__R=(-44 + up * 34, 0, 8),
        tool=(0, 0, 0),
    )


# --- once over

LUNGE = {".L": ((0.085, -0.13, 0.052), 0, 8), ".R": ((-0.08, 0.13, 0.066), 24, -16)}
WIDE = {".L": ((0.1, -0.05, 0.052), 0, 16), ".R": ((-0.1, 0.06, 0.052), 0, -20)}

# The geologist's hammer, both hands on the last stroke.
STRIKE_UP = {
    "hips": {"at": (0, 0.03, -0.03), "turn": (-5, 0, -14)},
    "spine": (-6, 0, -8),
    "chest": (-8, 0, -14),
    "neck": (4, 0, 12),
    "head": (6, 0, 14),
    "arm.L": (-40, -8, 0),
    "fore.L": (-50, 0, -16),
    "plant": LUNGE,
    "grasp": {".R": (-0.17, 0.0, 1.0)},
    "held": {"tool": (None, (-70, 0, 0))},
}
STRIKE_DOWN = {
    "hips": {"at": (0, -0.035, -0.07), "turn": (16, 0, 10)},
    "spine": (14, 0, 8),
    "chest": (12, 0, 12),
    "neck": (-10, 0, -10),
    "head": (-10, 0, -10),
    "arm.L": (14, -16, 0),
    "fore.L": (-46, 0, -10),
    "plant": LUNGE,
    "grasp": {".R": (-0.06, -0.31, 0.63)},
    "held": {"tool": (None, (12, 0, 0))},
}
TAP_BACK = over(STRIKE_DOWN, hips={"at": (0, 0.0, -0.05), "turn": (8, 0, 4)}, grasp={".R": (-0.1, -0.22, 0.78)}, held={"tool": (None, (-46, 0, 0))})

# The engineer leans on the drill.
BRACED = {
    "hips": {"at": (0, -0.03, -0.085), "turn": (14, 0, 0)},
    "spine": (10, 0, 0),
    "chest": (10, 0, 0),
    "neck": (-10, 0, 0),
    "head": (-14, 0, 0),
    "plant": LUNGE,
    "grasp": {".R": (-0.05, -0.17, 0.62), ".L": (0.035, -0.24, 0.66)},
    "held": {"tool": ((-0.03, -0.2, 0.6), (0, 0, 0))},
}


def _drill(shake, deep):
    return over(
        BRACED,
        chest=(10 + shake, shake, 0),
        head=(-14 - shake, 0, 0),
        grasp={".R": (-0.05 + shake * 0.002, -0.17 - deep, 0.62), ".L": (0.035 + shake * 0.002, -0.24 - deep, 0.66)},
        held={"tool": ((-0.03 + shake * 0.002, -0.2 - deep, 0.6 + shake * 0.0015), (shake * 0.7, 0, 0))},
    )


# Bare hands: lift a stone, throw it behind.
DIG_LOW = {
    "hips": {"at": (0, 0.04, -0.17), "turn": (34, 0, 0)},
    "spine": (20, 0, 0),
    "chest": (18, 0, 0),
    "neck": (-10, 0, 0),
    "head": (-14, 0, 0),
    "plant": WIDE,
    "grasp": {".R": (-0.07, -0.27, 0.16), ".L": (0.07, -0.27, 0.16)},
    "tool": AWAY,
}
DIG_LIFT = {
    "hips": {"at": (0, 0.035, -0.05), "turn": (4, 0, 0)},
    "spine": (2, 0, 12),
    "chest": (0, 0, 14),
    "neck": (6, 0, 6),
    "head": (4, 0, 0),
    "plant": WIDE,
    "grasp": {".R": (-0.03, -0.2, 0.6), ".L": (0.11, -0.19, 0.6)},
    "tool": AWAY,
}
DIG_THROW = {
    "hips": {"at": (0.02, 0.02, -0.035), "turn": (2, 0, 24)},
    "spine": (0, 0, 20),
    "chest": (-2, 0, 24),
    "neck": (0, 0, 14),
    "head": (0, 0, 12),
    "plant": WIDE,
    "grasp": {".R": (0.17, -0.1, 0.66), ".L": (0.27, 0.04, 0.68)},
    "tool": AWAY,
}

# An anchor above, a knot, the whole weight on it to try.
RIG_UP = {
    "hips": {"at": (0, 0.0, 0.0), "turn": (-4, 0, 0)},
    "spine": (-5, 0, 0),
    "chest": (-8, 0, 0),
    "neck": (-10, 0, 0),
    "head": (-16, 0, 0),
    "plant": {".L": ((0.07, -0.03, 0.07), 24, 6), ".R": ((-0.07, 0.03, 0.07), 24, -8)},
    "grasp": {".R": (-0.045, -0.13, 1.1), ".L": (0.045, -0.14, 1.06)},
    "tool": AWAY,
}
RIG_KNOT = over(RIG_UP, grasp={".R": (-0.07, -0.16, 1.03), ".L": (0.06, -0.12, 1.11)}, head=(-16, 4, 4))
RIG_PULL = {
    "hips": {"at": (0, 0.07, -0.12), "turn": (-8, 0, 0)},
    "spine": (-2, 0, 0),
    "chest": (2, 0, 0),
    "neck": (-10, 0, 0),
    "head": (-14, 0, 0),
    "plant": LUNGE,
    "grasp": {".R": (-0.03, -0.17, 0.78), ".L": (0.03, -0.18, 0.86)},
    "tool": AWAY,
}

KNEEL = {
    "hips": {"at": (0, 0.03, -0.225), "turn": (12, 0, 0)},
    "spine": (14, 0, 0),
    "chest": (14, 0, 0),
    "neck": (4, 0, 0),
    "head": (8, 0, 0),
    "plant": {".L": ((0.08, -0.14, 0.052), 0, 10), ".R": ((-0.07, 0.235, 0.075), 74, -6)},
    "grasp": {".R": (-0.05, -0.24, 0.3), ".L": (0.06, -0.25, 0.3)},
    "tool": AWAY,
}
WRAP = over(KNEEL, grasp={".R": (0.02, -0.27, 0.36), ".L": (-0.01, -0.22, 0.25)}, head=(8, 0, 8), chest=(14, 0, 6))

AHEAD = {
    "hips": {"at": (0, -0.01, -0.02), "turn": (5, 0, 8)},
    "spine": (3, 0, 4),
    "chest": (3, 0, 8),
    "neck": (-2, 0, 0),
    "head": (-4, 0, -4),
    "arm.L": (8, -6, 0),
    "fore.L": (-28, 0, -8),
    "plant": LUNGE,
}


def _light(way):
    """A lamp held out, towards the left or the right."""
    return over(
        AHEAD,
        spine=(3, 0, 4 + way * 0.2),
        chest=(3, 0, 8 + way * 0.35),
        neck=(-2, 0, way * 0.25),
        head=(-4, 0, -4 + way * 0.35),
        grasp={".R": (-0.1 + math.sin(math.radians(way)) * 0.16, -0.27, 0.77)},
        held={"tool": (None, (0, 0, way))},
    )


AIM = {
    "hips": {"at": (0, 0.01, -0.045), "turn": (6, 0, 0)},
    "spine": (4, 0, 0),
    "chest": (4, 0, 0),
    "neck": (-3, 0, 0),
    "head": (-6, 0, 0),
    "plant": LUNGE,
    "grasp": {".R": (-0.045, -0.215, 0.745), ".L": (0.03, -0.235, 0.735)},
    "held": {"tool": ((-0.02, -0.24, 0.74), (0, 0, 0))},
}
PULSE = over(
    AIM,
    hips={"at": (0, 0.025, -0.05), "turn": (3, 0, 0)},
    chest=(0, 0, 0),
    grasp={".R": (-0.045, -0.19, 0.755), ".L": (0.03, -0.21, 0.745)},
    held={"tool": ((-0.02, -0.215, 0.75), (-7, 0, 0))},
)


def _reel(t):
    """One hand holds the reel, the other winds the line in."""
    a = t * TAU
    return {
        "hips": {"at": (0, 0.015, -0.03), "turn": (8, 0, 0)},
        "spine": (6, 0, 0),
        "chest": (6, 0, 0),
        "neck": (8, 0, 0),
        "head": (12 - 20 * smoothstep(1.6, 2, t), 0, 6),
        "plant": FEET,
        "grasp": {".R": (-0.07, -0.16, 0.6), ".L": (0.05, -0.26 + math.cos(a) * 0.03, 0.615 + math.sin(a) * 0.03)},
        "held": {"tool": ((-0.05, -0.175, 0.61), (0, 0, 0))},
    }


def _scan(way):
    """The scout, a knee bent, the monocular at the eye, towards the left or the right."""
    a = math.radians(way)

    def turned(x, y, z):
        return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)

    return {
        "hips": {"at": (0, 0.0, -0.05), "turn": (6, 0, way * 0.15)},
        "spine": (2, 0, way * 0.15),
        "chest": (-2, 0, way * 0.2),
        "neck": (-2, 0, way * 0.2),
        "head": (-4, 0, way * 0.3),
        "plant": LUNGE,
        "grasp": {".R": turned(-0.045, -0.15, 0.872), ".L": turned(0.03, -0.18, 0.865)},
        "held": {"tool": (turned(-0.018, -0.165, 0.876), (0, 0, way))},
    }


# The leader follows the map with a finger, then looks up at the cave.
CHART = {
    "hips": {"at": (0, 0.008, -0.01), "turn": (4, 0, 0)},
    "spine": (4, 0, 0),
    "chest": (5, 0, 0),
    "neck": (12, 0, 0),
    "head": (18, 0, 0),
    "plant": FEET,
    "grasp": {".R": (-0.085, -0.2, 0.69), ".L": (0.09, -0.21, 0.7)},
    "held": {"tool": ((-0.075, -0.215, 0.7), (0, -50, 90))},
}
CHART_UP = over(CHART, neck=(-4, 0, 10), head=(-6, 0, 22))


def _under(deep, pitch, arms):
    """Head first: `deep` under the ground, `pitch` the trunk, `arms` how far ahead they reach."""
    return {
        "root": {"at": (0, -0.12, deep)},
        "hips": (pitch, 0, 0),
        "spine": (6, 0, 0),
        "chest": (6, 0, 0),
        "neck": (-6, 0, 0),
        "head": (-4, 0, 0),
        "arm.L": (-arms, 6, 0),
        "arm.R": (-arms, -6, 0),
        "fore.L": (-10, 0, -10),
        "fore.R": (-10, 0, 10),
        "leg.L": (4, 0, 0),
        "leg.R": (-10, 0, 0),
        "shin.L": (10, 0, 0),
        "shin.R": (24, 0, 0),
        "foot.L": (30, 0, 0),
        "foot.R": (30, 0, 0),
        "tool": (80, 0, 0),
    }


READY = over(LOW, hips={"at": (0, 0.05, -0.16), "turn": (20, 0, 0)}, arm__L=(30, -10, 0), arm__R=(30, 10, 0), fore__L=(-10, 0, 0), fore__R=(-10, 0, 0), head=(-10, 0, 0))

# A hand to the headlamp, to turn it up, while looking around.
LAMP = over(STAND, hips={"at": (0, -0.005, -0.02), "turn": (7, 0, 0)}, spine=(5, 0, 6), chest=(5, 0, 10), neck=(2, 0, 10), head=(-6, 0, 16), grasp={".L": (0.085, -0.145, 0.965)})
LAMP_AWAY = over(LAMP, spine=(5, 0, -6), chest=(5, 0, -12), neck=(2, 0, -12), head=(-6, 0, -20), grasp={".L": (0.03, -0.155, 0.965)})

POINT = over(AHEAD, hips={"at": (0, -0.02, -0.025), "turn": (6, 0, -10)}, chest=(4, 0, -12), head=(-4, 0, 8), grasp={".L": (0.1, -0.36, 0.84)}, arm__R=(8, 4, 0), fore__R=(-24, 0, 8), tool=(30, 0, 0))

PRESS = over(LOW, grasp={".L": (-0.02, -0.17, 0.52)}, head=(6, 0, 12), neck=(6, 0, 8))
COVER = over(LOW, hips={"at": (0, 0.09, -0.275), "turn": (30, 0, 18)}, spine=(24, 0, 8), chest=(22, 0, 8), neck=(14, 0, 0), head=(18, 0, 0), tool=AWAY, grasp={".L": (0.075, -0.24, 0.56), ".R": (-0.07, -0.25, 0.55)})

HURT = over(
    STAND,
    hips={"at": (0.02, 0.06, -0.045), "turn": (-12, 4, 14)},
    spine=(14, 4, 8),
    chest=(16, 4, 10),
    neck=(10, 0, -6),
    head=(12, 0, -10),
    arm__R=(-26, 30, 0),
    fore__R=(-50, 0, 0),
    plant={".L": ((0.085, -0.02, 0.052), 0, 10), ".R": ((-0.085, 0.14, 0.056), 10, -24)},
    grasp={".L": (-0.02, -0.11, 0.66)},
)

STAGGER = over(
    STAND,
    hips={"at": (0.01, 0.05, -0.13), "turn": (-8, 8, 6)},
    spine=(18, 6, 0),
    chest=(20, 6, 8),
    neck=(12, 4, 0),
    head=(16, 6, 0),
    arm__L=(-24, -12, 0),
    arm__R=(-30, 18, 0),
    plant={".L": ((0.08, -0.06, 0.052), 0, 12), ".R": ((-0.08, 0.12, 0.07), 28, -16)},
)
SITTING = {
    "hips": {"at": (0, 0.12, -0.415), "turn": (-22, 0, 4)},
    "spine": (10, 0, 4),
    "chest": (14, 0, 6),
    "neck": (16, 0, 0),
    "head": (20, 0, 8),
    "arm.R": (40, 30, 0),
    "fore.R": (-16, 0, 0),
    "tool": (20, 30, 0),
    "plant": {".L": ((0.09, -0.19, 0.052), -12, 12), ".R": ((-0.08, -0.3, 0.06), -24, -12)},
    "grasp": {".L": (-0.01, -0.06, 0.28)},
}

# A hand on the knee to push up.
RISING = {
    "hips": {"at": (0, 0.03, -0.2), "turn": (26, 0, 0)},
    "spine": (14, 0, 0),
    "chest": (10, 0, 0),
    "neck": (-4, 0, 0),
    "head": (-4, 0, 0),
    "arm.R": (-10, 14, 0),
    "fore.R": (-20, 0, 0),
    "tool": (30, 0, 0),
    "plant": {".L": ((0.085, -0.12, 0.052), 0, 10), ".R": ((-0.075, 0.13, 0.085), 46, -10)},
    "grasp": {".L": (0.085, -0.17, 0.37)},
}


def animate_all(rig):
    loops = {
        "Idle": cycle(180, 24, _idle),
        "Run": cycle(16, 16, _run),
        "Climb": cycle(24, 16, _climb),
        "Slip": cycle(20, 10, _slip),
        "Sidle": cycle(16, 16, _sidle),
        "Hidden": cycle(120, 12, _hidden),
        "Swim": cycle(40, 8, _swim),
        "Down": cycle(90, 6, _down),
        "Taken": cycle(20, 8, _taken),
        "Cheer": cycle(40, 10, _cheer),
    }
    once = {
        "Strike": {1: STAND, 9: STRIKE_UP, 11: STRIKE_UP, 15: STRIKE_DOWN, 18: STRIKE_DOWN, 26: STRIKE_UP, 28: STRIKE_UP, 32: STRIKE_DOWN, 36: STRIKE_DOWN, 48: STAND},
        "Drill": {1: STAND, 10: BRACED, **{12 + 2 * i: _drill((-1) ** i, 0.0035 * i) for i in range(13)}, 40: BRACED, 50: STAND},
        "Dig": {1: STAND, 9: DIG_LOW, 12: DIG_LOW, 18: DIG_LIFT, 23: DIG_THROW, 26: DIG_THROW, 34: DIG_LOW, 37: DIG_LOW, 43: DIG_LIFT, 48: DIG_THROW, 60: STAND},
        "Rig": {1: STAND, 10: RIG_UP, 15: RIG_KNOT, 20: RIG_UP, 25: RIG_KNOT, 33: RIG_PULL, 39: RIG_PULL, 50: STAND},
        "Tend": {1: STAND, 11: KNEEL, 17: WRAP, 23: KNEEL, 29: WRAP, 35: KNEEL, 48: STAND},
        "Light": {1: STAND, 9: _light(0), 17: _light(30), 23: _light(26), 33: _light(-26), 38: _light(-22), 50: STAND},
        "Tap": {1: STAND, 9: TAP_BACK, 12: STRIKE_DOWN, 17: TAP_BACK, 20: STRIKE_DOWN, 25: TAP_BACK, 28: STRIKE_DOWN, 34: over(STRIKE_DOWN, head=(4, 0, 18)), 46: STAND},
        "Reel": {1: STAND, 9: _reel(0), **{9 + 2 * i: _reel(i / 8) for i in range(1, 17)}, 52: STAND},
        "Look": {1: STAND, 9: LAMP, 16: LAMP, 26: LAMP_AWAY, 33: LAMP_AWAY, 44: STAND},
        "Emit": {1: STAND, 9: AIM, 13: AIM, 15: PULSE, 18: AIM, 20: PULSE, 23: AIM, 25: PULSE, 31: AIM, 42: STAND},
        "Scan": {1: STAND, 9: _scan(0), 17: _scan(32), 23: _scan(28), 33: _scan(-30), 38: _scan(-26), 50: STAND},
        "Read": {1: STAND, 9: CHART, 17: over(CHART, head=(18, 0, 10)), 23: over(CHART, head=(18, 0, -8)), 30: CHART_UP, 36: CHART_UP, 46: STAND},
        "Dive": {1: STAND, 7: READY, 10: READY, 15: _under(-0.25, 66, 150), 20: _under(-0.95, 100, 165), 26: _under(-2.0, 110, 165)},
        "Surface": {1: _under(-1.5, 0, 168), 9: _under(-0.25, -4, 150), 14: {**_swim(0.3), "root": {"at": (0, 0, -0.1)}}, 20: {**_swim(0.55), "root": {"at": (0, 0, -0.16)}}, 29: RISING, 32: RISING, 42: STAND},
        "Point": {1: STAND, 9: POINT, 19: over(POINT, head=(-4, 0, 2)), 30: STAND},
        "Blast": {1: STAND, 9: PRESS, 14: PRESS, 18: COVER, 30: COVER, 42: STAND},
        "Hurt": {1: STAND, 5: HURT, 10: HURT, 24: STAND},
        "Fall": {1: STAND, 7: STAGGER, 11: STAGGER, 17: SITTING, 19: SITTING, 26: over(LYING, hips={"at": (0, 0.11, -0.385), "turn": (-80, 14, 0)}), 30: LYING},
        "Rise": {1: LYING, 7: over(LYING, neck=(16, 0, -8), head=(16, 0, -16)), 18: SITTING, 23: SITTING, 32: RISING, 35: RISING, 47: STAND},
    }
    for name, frames in loops.items():
        animate(rig, name, frames, loops=True)
    for name, frames in once.items():
        animate(rig, name, frames)
    return list(loops) + list(once)

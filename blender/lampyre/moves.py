"""What the explorers do. Angles are in degrees: see `rig`. They look towards -y.

A limb that hangs goes forward with a negative x; a trunk leans forward with a positive one.
"""

import math

from .kit import TAU
from .rig import animate, cycle, over

# Arms along the body rather than away from it, as the models are built.
STAND = {
    "arm.L": (0, 12, 0),
    "arm.R": (0, -12, 0),
    "fore.L": (-14, 0, 0),
    "fore.R": (-14, 0, 0),
    "leg.L": (0, -2, 0),
    "leg.R": (0, 2, 0),
}

CROUCH = {
    "root": {"at": (0, 0.02, 0)},
    "hips": {"at": (0, 0.05, -0.155), "turn": (18, 0, 0)},
    "spine": (16, 0, 0),
    "chest": (16, 0, 0),
    "head": (-4, 0, 0),
    "leg.L": (-112, -10, 0),
    "leg.R": (-112, 10, 0),
    "shin.L": (128, 0, 0),
    "shin.R": (128, 0, 0),
    "foot.L": (-34, 0, 0),
    "foot.R": (-34, 0, 0),
    "arm.L": (-62, -16, 0),
    "arm.R": (-62, 16, 0),
    "fore.L": (-78, 0, -38),
    "fore.R": (-78, 0, 38),
    "tail": (34, 0, 0),
}

KNEEL = {
    "hips": {"at": (0, 0.03, -0.14), "turn": (10, 0, 0)},
    "spine": (12, 0, 0),
    "chest": (10, 0, 0),
    "head": (8, 0, 0),
    "leg.L": (-86, -6, 0),
    "leg.R": (-8, 4, 0),
    "shin.L": (84, 0, 0),
    "shin.R": (96, 0, 0),
    "foot.L": (-4, 0, 0),
    "foot.R": (20, 0, 0),
    "arm.L": (-48, 4, 0),
    "arm.R": (-48, -4, 0),
    "fore.L": (-32, 0, -10),
    "fore.R": (-32, 0, 10),
    "tail": (16, 0, 0),
}

# On the back: the camera looks from above, and a face tells more than a coat.
LYING = {
    "root": {"at": (0, -0.36, 0.085), "turn": (-90, 0, 0)},
    "head": (10, 0, 24),
    "arm.L": (-8, -34, 0),
    "arm.R": (6, 46, 0),
    "fore.L": (-20, 0, 0),
    "fore.R": (-38, 0, 0),
    "leg.L": (-16, -6, 0),
    "leg.R": (2, 10, 0),
    "shin.L": (26, 0, 0),
    "shin.R": (6, 0, 0),
    "eyes": {"size": (1, 0.12, 1)},
    "lamp": (60, 0, 0),
}


def _wave(t, turns=1, shift=0.0):
    return math.sin((t * turns + shift) * TAU)


def _idle(t):
    breath = _wave(t, 2)
    look = _wave(t) * 10
    blink = 0.1 if 0.44 < t < 0.5 else 1
    return over(
        STAND,
        hips={"at": (_wave(t) * 0.004, 0, breath * 0.0035), "turn": (0, _wave(t) * 1.2, 0)},
        chest=(breath * 1.6, 0, look * 0.15),
        head=(-breath * 1.2, _wave(t, 1, 0.2) * 2, look),
        eyes={"size": (1, blink, 1)},
        arm__L=(breath * 2, 12 - breath * 1.6, 0),
        arm__R=(breath * 2, -12 + breath * 1.6, 0),
        scarf=(breath * 4, _wave(t) * 5, 0),
        tail=(breath * 2, 0, 0),
        lamp=(0, _wave(t, 2, 0.15) * 6, 0),
        hat=(breath * 3, _wave(t) * 2, 0),
    )


def _stride(swing, knee, lean, bounce, arms):
    def pose(t):
        left, right = math.cos(t * TAU), -math.cos(t * TAU)
        # The knee folds while the foot comes forward, in the air.
        fold_left = max(0.0, _wave(t, 1, 0.5)) * knee
        fold_right = max(0.0, _wave(t)) * knee
        beat = math.cos(t * 2 * TAU)
        return over(
            STAND,
            hips={"at": (_wave(t) * 0.008, 0, -beat * bounce), "turn": (lean, _wave(t) * 3, right * 6)},
            spine=(lean * 0.4, 0, left * 4),
            chest=(lean * 0.3, 0, left * 7),
            head=(-lean * 1.1, 0, right * 5),
            leg__L=(-left * swing, -2, 0),
            leg__R=(-right * swing, 2, 0),
            shin__L=(fold_left + 6, 0, 0),
            shin__R=(fold_right + 6, 0, 0),
            foot__L=(left * 12 - fold_left * 0.15, 0, 0),
            foot__R=(right * 12 - fold_right * 0.15, 0, 0),
            arm__L=(left * arms, 10, 0),
            arm__R=(right * arms, -10, 0),
            fore__L=(-18 - arms * 0.5 - max(0, -left) * 14, 0, 0),
            fore__R=(-18 - arms * 0.5 - max(0, -right) * 14, 0, 0),
            tail=(10 + lean + beat * 6, 0, 0),
            scarf=(-16 - lean - beat * 9, _wave(t) * 8, 0),
            lamp=(-beat * 10, _wave(t) * 14, 0),
            hat=(-5 - beat * 7, 0, 0),
        )

    return pose


def _hidden(t):
    breath = _wave(t, 2)
    peek = _wave(t)
    return over(
        CROUCH,
        chest=(16 + breath * 1.5, 0, 0),
        head=(-6 - max(0, peek) * 10, 0, peek * 22),
        hat=(4, 0, 0),
        eyes={"size": (1, 1.12, 1)},
        scarf=(22, 0, 0),
        lamp=(-46, 0, 0),
    )


def _swim(t):
    """Waist deep, pushing the water away with the arms."""
    push = (1 - math.cos(t * TAU)) / 2
    return over(
        STAND,
        root={"at": (0, 0, -0.13 + _wave(t) * 0.012)},
        hips=(16, 0, _wave(t) * 5),
        chest=(10, 0, -_wave(t) * 5),
        head=(-24, 0, 0),
        arm__L=(-78 + push * 20, 10 - push * 62, 0),
        arm__R=(-78 + push * 20, -10 + push * 62, 0),
        fore__L=(-26, 0, -26 + push * 40),
        fore__R=(-26, 0, 26 - push * 40),
        leg__L=(_wave(t) * 24, 0, 0),
        leg__R=(-_wave(t) * 24, 0, 0),
        shin__L=(20 + _wave(t, 1, 0.25) * 16, 0, 0),
        shin__R=(20 - _wave(t, 1, 0.25) * 16, 0, 0),
        tail=(24, 0, 0),
        scarf=(-34, _wave(t) * 10, 0),
    )


def _down(t):
    breath = _wave(t)
    return over(LYING, chest=(breath * 2, 0, 0), head=(10 + breath, 0, 24), arm__L=(-8, -34 - breath, 0))


def _taken(t):
    """Dragged down into the dark, arms up."""
    beat = _wave(t, 2)
    return over(
        STAND,
        hips={"at": (beat * 0.012, 0, 0), "turn": (-12, beat * 8, beat * 10)},
        chest=(-14, beat * -6, 0),
        head=(-34, beat * 10, 0),
        eyes={"size": (1, 1.3, 1)},
        arm__L=(-160 + beat * 14, 24, 0),
        arm__R=(-160 - beat * 14, -24, 0),
        fore__L=(-10 - beat * 18, 0, 0),
        fore__R=(-10 + beat * 18, 0, 0),
        leg__L=(10 + beat * 16, -6, 0),
        leg__R=(10 - beat * 16, 6, 0),
        shin__L=(26, 0, 0),
        shin__R=(26, 0, 0),
        scarf=(-90, 0, 0),
        tail=(-10, 0, 0),
    )


def _cheer(t):
    """Jumps with both arms up, on the way out."""
    up = max(0.0, _wave(t, 1, -0.1))
    down = max(0.0, _wave(t, 1, 0.4))
    return over(
        STAND,
        hips={"at": (0, 0, up * 0.16 - down * 0.055), "turn": (down * 10, 0, 0)},
        chest=(-up * 12 + down * 8, 0, 0),
        head=(-up * 16, 0, 0),
        arm__L=(-70 - up * 92, -18 + up * 44, 0),
        arm__R=(-70 - up * 92, 18 - up * 44, 0),
        fore__L=(-60 + up * 44, 0, 0),
        fore__R=(-60 + up * 44, 0, 0),
        leg__L=(-down * 46 + up * 12, -4, 0),
        leg__R=(-down * 46 - up * 16, 4, 0),
        shin__L=(down * 74 + up * 40, 0, 0),
        shin__R=(down * 74 + up * 14, 0, 0),
        foot__L=(-down * 28 + up * 30, 0, 0),
        foot__R=(-down * 28 + up * 30, 0, 0),
        scarf=(-up * 70 + down * 20, 0, 0),
        tail=(-up * 20 + down * 24, 0, 0),
        hat=(-up * 16 + down * 12, 0, 0),
        lamp=(down * 20 - up * 30, 0, 0),
    )


WORK_UP = over(
    STAND,
    hips={"at": (0, 0.01, -0.015), "turn": (-6, 0, 0)},
    spine=(-8, 0, 12),
    chest=(-10, 0, 14),
    head=(6, 0, -14),
    arm__L=(-136, 14, 0),
    arm__R=(-152, -18, 0),
    fore__L=(-46, 0, -12),
    fore__R=(-50, 0, 12),
    leg__L=(-20, -4, 0),
    leg__R=(16, 6, 0),
    shin__L=(16, 0, 0),
    shin__R=(10, 0, 0),
    tool=(-30, 0, 0),
)
WORK_DOWN = over(
    STAND,
    hips={"at": (0, 0.03, -0.075), "turn": (34, 0, 0)},
    spine=(22, 0, -6),
    chest=(18, 0, -8),
    head=(-22, 0, 6),
    arm__L=(-64, 6, 0),
    arm__R=(-60, -4, 0),
    fore__L=(-12, 0, -14),
    fore__R=(-8, 0, 12),
    leg__L=(-56, -6, 0),
    leg__R=(-14, 8, 0),
    shin__L=(52, 0, 0),
    shin__R=(40, 0, 0),
    foot__L=(-26, 0, 0),
    foot__R=(-30, 0, 0),
    tool=(58, 0, 0),
    tail=(-12, 0, 0),
    scarf=(-30, 0, 0),
)

SIGNAL = over(
    STAND,
    hips=(-4, 0, 0),
    chest=(-8, 0, 10),
    head=(-16, 0, -6),
    arm__L=(8, 26, 0),
    arm__R=(-156, -18, 0),
    fore__R=(-14, 0, 0),
    tool=(14, 0, 0),
    scarf=(-12, 0, 0),
)

MOUTH = (0, -0.155, 0.7)
WHISTLE_IN = over(
    STAND,
    chest=(-8, 0, 0),
    head=(-8, 0, 0),
    grasp={".R": (-0.035, -0.185, 0.69), ".L": (0.05, -0.2, 0.67)},
    held={"tool": (MOUTH, (-10, 0, 0))},
)
WHISTLE_OUT = over(
    WHISTLE_IN,
    hips=(5, 0, 0),
    chest=(6, 0, 0),
    head=(-2, 0, 0),
    eyes={"size": (1, 0.2, 1)},
    scarf=(-18, 0, 0),
    grasp={".R": (-0.035, -0.225, 0.675), ".L": (0.05, -0.24, 0.655)},
    held={"tool": ((0, -0.192, 0.688), (-4, 0, 0))},
)

# A hand over the eyes, to one side then to the other.
LOOK = over(STAND, hips=(6, 0, 0), chest=(6, 0, 16), head=(2, 0, 22), grasp={".L": (0.1, -0.155, 0.825)})
LOOK_AWAY = over(STAND, hips=(6, 0, 0), chest=(6, 0, -12), head=(2, 0, -24), grasp={".L": (0.05, -0.16, 0.825)})

SPY = over(
    STAND,
    hips=(4, 0, 0),
    chest=(4, 0, -6),
    head=(0, 0, 4),
    eyes={"size": (1, 0.45, 1)},
    grasp={".R": (-0.07, -0.19, 0.745), ".L": (0.01, -0.29, 0.735)},
    held={"tool": ((-0.05, -0.165, 0.762), (0, 0, 0))},
)

DOWSE = over(
    STAND,
    hips={"at": (0, 0, -0.015), "turn": (8, 0, 0)},
    chest=(8, 0, 0),
    head=(14, 0, 0),
    grasp={".R": (-0.06, -0.205, 0.5), ".L": (0.06, -0.205, 0.5)},
    held={"tool": ((0, -0.24, 0.5), (0, 0, 0))},
)


def _dowse(lean, side):
    """The rod finds the water by itself: it dips, and the hands follow."""
    return over(DOWSE, head=(14, 0, side * 2), held={"tool": ((0, -0.24, 0.5), (lean, 0, side))})


REACH = over(STAND, hips={"at": (0, 0, -0.02), "turn": (10, 0, 0)}, chest=(12, 0, 0), head=(-8, 0, 0), arm__L=(-92, 8, 0), arm__R=(-92, -8, 0), fore__L=(-8, 0, 0), fore__R=(-8, 0, 0), leg__L=(-22, 0, 0), shin__L=(18, 0, 0), leg__R=(14, 0, 0))

HURT = over(
    STAND,
    hips={"at": (0, 0.05, -0.03), "turn": (-16, 0, 0)},
    spine=(-12, 0, 0),
    chest=(-14, 0, 16),
    head=(18, 0, -14),
    eyes={"size": (1, 0.15, 1)},
    arm__L=(-42, -34, 0),
    arm__R=(-30, 36, 0),
    fore__L=(-60, 0, 0),
    fore__R=(-50, 0, 0),
    leg__L=(-26, -4, 0),
    leg__R=(12, 6, 0),
    shin__L=(24, 0, 0),
    shin__R=(18, 0, 0),
    scarf=(40, 0, 0),
    lamp=(50, 0, 0),
    hat=(22, 0, 0),
)

STAGGER = over(
    STAND,
    hips={"at": (0, 0.03, -0.09), "turn": (-10, 8, 0)},
    spine=(14, 6, 0),
    chest=(18, 8, 10),
    head=(24, 10, 0),
    eyes={"size": (1, 0.4, 1)},
    arm__L=(-20, -10, 0),
    arm__R=(-34, 20, 0),
    leg__L=(-44, -6, 0),
    leg__R=(-34, 8, 0),
    shin__L=(66, 0, 0),
    shin__R=(62, 0, 0),
    foot__L=(-20, 0, 0),
    foot__R=(-26, 0, 0),
)

TENDING = over(KNEEL, arm__L=(-58, 2, 0), arm__R=(-40, -2, 0), fore__L=(-20, 0, -14), fore__R=(-46, 0, 14), head=(14, 0, 6))


def animate_all(rig):
    loops = {
        "Idle": cycle(96, 16, _idle),
        "Walk": cycle(22, 8, _stride(30, 52, 5, 0.012, 26)),
        "Run": cycle(16, 8, _stride(46, 84, 15, 0.022, 48)),
        "Hidden": cycle(96, 12, _hidden),
        "Swim": cycle(36, 8, _swim),
        "Down": cycle(90, 6, _down),
        "Taken": cycle(20, 8, _taken),
        "Cheer": cycle(24, 8, _cheer),
    }
    once = {
        "Work": {1: STAND, 8: WORK_UP, 11: WORK_UP, 15: WORK_DOWN, 19: WORK_DOWN, 27: WORK_UP, 30: WORK_UP, 34: WORK_DOWN, 39: WORK_DOWN, 50: STAND},
        "Tend": {1: STAND, 10: KNEEL, 18: TENDING, 26: KNEEL, 34: TENDING, 42: KNEEL, 52: STAND},
        "Signal": {1: STAND, 9: SIGNAL, 14: over(SIGNAL, arm__R=(-162, -10, 0)), 20: over(SIGNAL, arm__R=(-154, -28, 0)), 26: over(SIGNAL, arm__R=(-162, -10, 0)), 32: SIGNAL, 42: STAND},
        "Whistle": {1: STAND, 9: WHISTLE_IN, 14: WHISTLE_OUT, 27: WHISTLE_OUT, 32: WHISTLE_IN, 42: STAND},
        "Look": {1: STAND, 9: LOOK, 15: LOOK, 24: LOOK_AWAY, 31: LOOK_AWAY, 42: STAND},
        "Spy": {1: STAND, 10: SPY, 20: over(SPY, chest=(4, 0, 8)), 32: SPY, 44: STAND},
        "Dowse": {1: STAND, 9: DOWSE, 14: _dowse(-10, 5), 19: _dowse(10, -5), 24: _dowse(34, 0), 27: _dowse(26, 0), 30: _dowse(34, 0), 36: DOWSE, 46: STAND},
        "Reach": {1: STAND, 6: over(REACH, arm__L=(-50, 4, 0), arm__R=(-50, -4, 0), chest=(-8, 0, 0)), 12: REACH, 19: REACH, 28: STAND},
        "Hurt": {1: STAND, 5: HURT, 9: HURT, 20: STAND},
        "Fall": {1: STAND, 7: STAGGER, 11: STAGGER, 19: over(LYING, root={"at": (0, -0.3, 0.13), "turn": (-78, 0, 0)}), 22: LYING, 25: over(LYING, root={"at": (0, -0.35, 0.105), "turn": (-88, 0, 0)}), 28: LYING},
    }
    for name, frames in loops.items():
        animate(rig, name, frames, loops=True)
    for name, frames in once.items():
        animate(rig, name, frames)
    return list(loops) + list(once)

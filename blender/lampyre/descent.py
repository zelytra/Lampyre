"""What the opening of a game needs: the lift before it fell, and the shaft it goes down.

The wreck that stays on the board is the lift room of `rooms.py`: same deck, same gantry, straight.
"""

import math
import random

import numpy as np

from . import flora
from .kit import TAU, box, linear, mix, smoothstep, tube
from .paint import rough as clouds
from .rooms import CLIFF, CREST, RUST, STEEL
from .stone import BLUE, CYAN, Piece, broken, rocky

SIDE = 0.66
BEAM = 1.37
# Where the slings meet, and where the cable gives way.
RING = 2.0
# The height of the stretch of shaft that the game repeats.
STRETCH = 5.0
YELLOW = "#e0a326"


def _cage():
    piece, rough = Piece("cage"), random.Random(2)
    for column in range(3):
        for row in range(3):
            plate = box(0.42, 0.42, 0.016).moved(((column - 1) * 0.43, (row - 1) * 0.43, -0.004))
            light = rough.uniform(0.8, 1.1)
            piece.add(plate, lambda p, k=light: tuple(c * k for c in mix(linear("#5c6970"), linear(RUST), 0.4 * (math.sin(p.x * 9 + p.y * 5) > 0.6))), sharp=20)
    for k in (-1, 1):
        piece.add(box(SIDE * 2 + 0.06, 0.045, 0.06).moved((0, SIDE * k, 0.0)), YELLOW, sharp=20)
        piece.add(box(0.045, SIDE * 2 + 0.06, 0.06).moved((SIDE * k, 0, 0.0)), YELLOW, sharp=20)
        # Girders under the deck: it is seen from below as it falls.
        piece.add(box(0.05, SIDE * 2, 0.07).moved((0.3 * k, 0, -0.06)), "#6d5a2a", sharp=20)
        post = tube([(SIDE * k, SIDE, 0.0), (SIDE * k, SIDE, BEAM)], (0.03, 0.03), 4)
        piece.add(post, lambda p: mix(linear(YELLOW), linear(RUST), smoothstep(0.35, 0.0, p.z)), sharp=40)
        for z in (0.34, 0.72):
            piece.add(tube([(SIDE * k, SIDE, z), (SIDE * k, -SIDE, z * 0.72)], 0.012, 5), "#8f7a3c", sharp=90)
        piece.add(tube([(SIDE * k, -SIDE, 0.0), (SIDE * k, -SIDE, 0.53)], 0.018, 5), YELLOW, sharp=90)
        piece.add(tube([(SIDE * k, SIDE, BEAM), (0, 0, RING)], 0.011, 5), "#8d979c", sharp=90)
        piece.add(tube([(SIDE * k, -SIDE, 0.5), (0, 0, RING)], 0.009, 5), "#8d979c", sharp=90)
    piece.add(box(1.34, 0.07, 0.085).moved((0, SIDE, BEAM)), lambda p: mix(linear(YELLOW), linear("#16191b"), 1.0 if math.sin((p.x + p.z) * 34) > 0 else 0.0), sharp=20)
    ring = [(math.cos(i / 14 * TAU) * 0.05, 0, RING + 0.03 + math.sin(i / 14 * TAU) * 0.05) for i in range(15)]
    piece.add(tube(ring, 0.014, 5, False), STEEL, sharp=90)
    lamp = (-0.34, SIDE - 0.05, 1.22)
    piece.add(box(0.2, 0.05, 0.09).moved(lamp, (-28, 0, 0)), "#23292d", sharp=20)
    piece.add(box(0.175, 0.004, 0.068).moved((lamp[0], lamp[1] - 0.026, lamp[2] - 0.012), (-28, 0, 0)), "#ffe3b0", glow=1.0, sharp=20)
    return piece


def _cable():
    """A cable of six strands, its frayed end at the bottom."""
    piece = Piece("cable")
    for strand in range(6):
        path = []
        for step in range(60):
            z = step / 59
            a = strand / 6 * TAU + z * 46
            out = 0.011 + 0.05 * smoothstep(0.035, 0.0, z)
            path.append((math.cos(a) * out, math.sin(a) * out, z * 9))
        piece.add(tube(path, 0.0085, 4), "#9aa5ab", sharp=90)
    return piece


def _shaft():
    """A stretch of shaft whose top meets its own bottom, open on the side it is seen from."""
    piece, rough = Piece("shaft"), random.Random(8)
    first, last = math.radians(-19), math.radians(241)
    around, up = np.meshgrid(np.linspace(first, last, 84), np.linspace(0, STRETCH, 52))

    def relief(height):
        points = np.stack([np.cos(around) * 3, np.sin(around) * 3, height], axis=-1).reshape(-1, 3).astype(np.float32)
        return (broken(points * 0.5, 31, 0.25, 0.09) * 3.4 + 0.3 * clouds(points, 0.9, 5, 4)).reshape(around.shape)

    # Towards its top it turns into what lies under its bottom.
    near = np.clip((up - STRETCH * 0.6) / (STRETCH * 0.4), 0, 1)
    near = near * near * (3 - 2 * near)
    wide = 3.2 - relief(up) * (1 - near) - relief(up - STRETCH) * near
    # Away from the ground: the game darkens and lights what is close to it.
    rows = np.stack([np.cos(around) * wide, np.sin(around) * wide, up + 1], axis=-1)
    color, mould = rocky(6, CLIFF, CREST, lush=0.25)
    piece.sheet(rows[::-1], color, mould, sharp=30)
    for a, z, color in ((66, 2.3, CYAN), (132, 4.3, CYAN), (98, 5.3, BLUE)):
        spots = []
        for _ in range(9):
            angle, height = math.radians(a + rough.gauss(0, 5)), z + rough.gauss(0, 0.28)
            row, column = int((height - 1) / STRETCH * 51), int((angle - first) / (last - first) * 83)
            far = wide[row, column] - 0.01
            spots.append((math.cos(angle) * far, math.sin(angle) * far, height))
        flora.buttons(piece, rough, spots, color, 0.028)
    return piece


def build():
    return [_cage().done(shade=0.5, reach=0.2), _cable().done(shade=0), _shaft().done(shade=0.5, reach=0.6)]

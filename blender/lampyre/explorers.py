"""The six cavers: one skeleton and one set of moves, six trades, each with the gear of its own.

Everybody stands one unit tall without their helmet and looks towards -y, their left hand on +x.
"""

import math
import os

import numpy as np
from mathutils import Vector

from . import paint
from . import rig as rigs
from .body import BONES, CARRIED, Body
from .kit import TAU, Model, ball, box, linear, loft, mix, ring, smoothstep, tube
from .outfit import DARK, STEEL, WEB, Dresser, curve, gloves, head, helmet, lathe, muddy
from .paint import Each, blend

# The hand closes around this line, which goes forward.
GRIP = Vector((-0.181, -0.03, 0.412))
SILVER = "#cdd5d6"


def _suit(dress, color, panel, bands=None, wear=0.8):
    """The oversuit: tough cloth on what rubs the rock, and bands that shine back if asked."""
    main, tough = np.array(linear(color)), np.array(linear(panel))

    def work(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        least = np.minimum.reduce
        sleeve = (z > 0.47) & (x > 0.094 + 0.2 * np.maximum(0, 0.74 - z))
        # How far inside each patch of tough cloth: negative is out.
        knee = np.minimum(0.345 - z, 0.012 - y)
        shoulder = z - 0.79 - 0.25 * np.maximum(0, 0.07 - x)
        elbow = np.where(sleeve, np.minimum(0.69 - z, y + 0.004), -1)
        seat = least([z - 0.455, 0.56 - z, y - 0.03])
        flank = np.where(sleeve, -1, least([z - 0.6, 0.775 - z, x - 0.066]))
        patch = np.maximum.reduce([knee, shoulder, elbow, seat, flank])
        cloth = blend(np.tile(main, (len(p), 1)), tough, patch > 0)
        # Its edge is folded, and sewn twice.
        cloth = blend(cloth, main * 0.35, np.abs(patch) < 0.0007)
        thread = (np.abs(patch + 0.0022) < 0.0004) & (np.sin((x + y + z) * 1500) > -0.3)
        cloth = blend(cloth, main * 1.5 + 0.06, thread * 0.8)
        if bands:
            # They shine back at a lamp.
            band = np.where(sleeve, np.abs(z - 0.715), np.minimum(np.abs(z - 0.672), np.abs(z - 0.392)))
            cloth = blend(cloth, linear("#3d4a2c"), band < 0.0105)
            cloth = blend(cloth, linear(bands), band < 0.0085)
        front = (y < -0.02) & (z > 0.5)
        flap = np.abs(p[:, 0] - 0.006)
        cloth = blend(cloth, tough * 0.6, front & (flap < 0.0042))
        teeth = np.sin(z * 2600) > 0
        return blend(cloth, (0.35, 0.36, 0.37), front & (flap < 0.0014) & teeth)

    body = dress.body
    dress.model.take(body.points, body.faces, body.normals, muddy(Each(work), wear), body.ties)


def _wetsuit(dress, color, panel):
    """Neoprene: two tones, seams between them."""
    main, other = np.array(linear(color)), np.array(linear(panel))

    def work(p):
        x, z = np.abs(p[:, 0]), p[:, 2]
        trunk = (x < 0.1) | (z < 0.5)
        edge = np.where(trunk & (z > 0.33), x - 0.056 - 0.014 * np.sin((z - 0.5) * 9), np.where(trunk, 0.31 - z, z - 0.6))
        skin = blend(np.tile(main, (len(p), 1)), other, edge > 0)
        skin = blend(skin, (0.004, 0.006, 0.007), np.abs(edge) < 0.0011)
        thread = (np.abs(np.abs(edge) - 0.0026) < 0.0004) & (np.sin((x + z) * 1700) > 0)
        return blend(skin, other * 1.6 + 0.02, thread * 0.7)

    body = dress.body
    dress.model.take(body.points, body.faces, body.normals, muddy(Each(work), 0.2), body.ties, "soft")


def _radio(dress, k=1):
    """Clipped to the chest strap, its microphone wire along the collar."""
    at, out = dress.body.skin((0.052 * k, -0.2, 0.755))
    at = at + out * 0.013
    model = dress.model
    model.add(box(0.024, 0.015, 0.042).moved(at, (-8, 0, 0)), DARK, "chest", "soft", bevel=0.003)
    model.add(box(0.016, 0.002, 0.011).moved(at + Vector((0, -0.0085, 0.009)), (-8, 0, 0)), "#7fe3c4", "chest", "glow")
    model.add(tube([at + Vector((0.008, 0, 0.018)), at + Vector((0.009, 0.002, 0.075))], [0.0026, 0.0016], 6), "#111315", "chest", "soft")


def _guide(dress, look):
    """Opens the way: two lamps on the helmet, one in the hand, the rope of the whole team."""
    model = dress.model
    _suit(dress, "#c98716", "#33373c")
    ring_at = dress.harness("#ffb347")
    dress.lanyards(ring_at, "#d8d4c6", "#c23a2e")
    dress.rack(-1, [STEEL, "#d8a13c", STEEL])
    dress.coil("#e6e0cf", "#2c74c9", side=1)
    _radio(dress, -1)
    helmet(model, "#ece7da", "#2b2f34", lamps=2, stripe="#f0a22e")
    # The floodlight: a battery for a handle, and a wide head.
    light = lathe([(0.011, -0.05), (0.0125, -0.046), (0.0125, 0.05), (0.02, 0.062), (0.036, 0.083), (0.038, 0.1), (0.034, 0.1)], 18)
    model.add(light.moved(GRIP, (90, 0, 0)), lambda p: linear("#f0a22e") if p.y < GRIP.y - 0.078 else linear("#24282c"), "tool", "soft")
    model.add(lathe([(0.0, 0.0), (0.0335, 0.0), (0.026, 0.004), (0.0, 0.005)], 18).moved(GRIP + Vector((0, -0.0985, 0)), (90, 0, 0)), "#fff6e0", "tool", "glow")


def _geologist(dress, look):
    """Reads the rock: a hammer, a laser to measure, a satchel of samples."""
    model = dress.model
    _suit(dress, "#2f66a3", "#23292f")
    ring_at = dress.harness("#6db6ff")
    dress.lanyards(ring_at, "#3c6ea8", "#e8e2d0")
    dress.kitbag("#3a4046", "#6db6ff", tall=0.2)
    helmet(model, "#3f83cc", "#23272b")
    # The satchel, its strap across the chest, and what was picked up today.
    bag = Vector((0.142, 0.012, 0.5))
    dress.strap([(0.1, -0.05, 0.6), (0.05, -0.09, 0.68), (-0.02, -0.09, 0.77), (-0.07, -0.02, 0.86), (-0.03, 0.09, 0.78), (0.05, 0.09, 0.68), (0.1, 0.05, 0.6)], 0.014, "#6b5237", out=0.006)
    canvas = muddy("#8a6b45", 0.6)
    model.add(box(0.04, 0.094, 0.082).moved(bag, (0, -6, 0)).bent(lambda p: p + Vector((0.008 * math.cos((p.y - bag.y) * 30), 0, 0))), canvas, "gear.L", bevel=0.009)
    model.add(box(0.009, 0.098, 0.05).moved(bag + Vector((0.0235, 0, 0.022)), (0, -6, 0)), "#5f4529", "gear.L", bevel=0.003)
    for at, size, tone in (((0.0, -0.022, 0.045), 0.018, "#8f8a80"), ((0.004, 0.012, 0.047), 0.0155, "#5c6672"), ((-0.006, 0.034, 0.043), 0.012, "#57c7e8")):
        rock = ball(size, 7, 5).bent(lambda p: p * (1 + 0.22 * math.sin(p.x * 310 + p.y * 170 + p.z * 230)))
        model.add(rock.moved(bag + Vector(at)), tone, "gear.L", "glow" if tone == "#57c7e8" else "matte", sharp=20)
    # The laser meter, on the other side.
    meter = dress.body.around((0, 0.006, 0.585), (-1, -0.25, 0)) + Vector((-0.014, 0, -0.028))
    model.add(box(0.016, 0.03, 0.06).moved(meter), "#e2b32f", "gear.R", "soft", bevel=0.003)
    model.add(box(0.002, 0.02, 0.018).moved(meter + Vector((-0.0085, 0, 0.012))), "#8ff0c8", "gear.R", "glow")
    # The hammer: a pick on one side, a square face on the other.
    model.add(tube([GRIP + Vector((0, 0.05, 0)), GRIP + Vector((0, -0.045, 0))], (0.0095, 0.0115), 10), "#1f5fa8", "tool", "soft")
    model.add(tube([GRIP + Vector((0, -0.04, 0)), GRIP + Vector((0, -0.165, 0))], 0.0062, 8), STEEL, "tool", "metal")
    top = GRIP + Vector((0, -0.17, 0))
    model.add(tube([top + Vector((0, 0.002, 0.012)), top + Vector((0, 0, -0.016)), top + Vector((0, 0.006, -0.05)), top + Vector((0, 0.017, -0.078))], [(0.0105, 0.0105), (0.0105, 0.0105), (0.008, 0.007), (0.002, 0.002)], 8), STEEL, "tool", "metal")
    model.add(box(0.022, 0.022, 0.03).moved(top + Vector((0, 0, 0.025))), STEEL, "tool", "metal", bevel=0.003)


def _diver(dress, look):
    """Goes where the cave is full: neoprene, a tank, a mask, and the line that leads back."""
    model = dress.model
    _wetsuit(dress, "#16262b", "#1f8f88")
    dress.belt((0, 0.006, 0.588), 0.024, WEB, thick=0.005)
    for a in (-0.9, -0.3, 0.5, 2.6, 3.4, 4.0):
        # The weights that hold a diver down.
        at = dress.body.around((0, 0.006, 0.588), (math.cos(a), math.sin(a), 0))
        out = Vector((math.cos(a), math.sin(a), 0))
        model.add(box(0.014, 0.032, 0.026).moved(at + out * 0.01, (0, 0, math.degrees(a))), "#4d5459", "hips", bevel=0.004)
    for k in (1, -1):
        dress.strap([(0.05 * k, -0.06, 0.6), (0.056 * k, -0.09, 0.7), (0.06 * k, -0.06, 0.8), (0.055 * k, 0.0, 0.86), (0.045 * k, 0.07, 0.8)], 0.017, WEB, out=0.003)
    dress.belt((0, 0.006, 0.7), 0.015, WEB, steps=18)
    # The tank on its plate, the valve, the hoses.
    tank = lathe([(0.02, 0.0), (0.04, 0.006), (0.045, 0.02), (0.045, 0.2), (0.041, 0.222), (0.026, 0.24), (0.013, 0.248), (0.013, 0.262)], 20)
    base = Vector((0, 0.13, 0.575))
    model.add(tank.moved(base), lambda p: linear("#f2f2ea") if p.z > base.z + 0.185 else (linear("#1b1d1f") if p.z > base.z + 0.168 or p.z < base.z + 0.022 else linear("#e0b02c")), "pack", "shell")
    model.add(box(0.07, 0.008, 0.18).moved((0, 0.084, 0.69)), "#3a4146", "pack", "metal", bevel=0.003)
    for z in (0.63, 0.74):
        model.add(loft([ring((0, 0.13, z + d), r, r, 20) for d, r in ((-0.009, 0.0455), (-0.009, 0.048), (0.009, 0.048), (0.009, 0.0455))], False, False), WEB, "pack")
    model.add(box(0.05, 0.016, 0.016).moved((0, 0.13, 0.842)), STEEL, "pack", "metal", bevel=0.003)
    for k in (1, -1):
        model.add(lathe([(0.0095, 0.0), (0.0105, 0.004), (0.0105, 0.012), (0.008, 0.016)], 10).moved((0.025 * k, 0.13, 0.842), (0, 90 * k, 0)), "#1b1d1f", "pack", "soft")
    mouth = Vector((0.012, -0.074, 0.806))
    hoses = [
        [(0.012, 0.118, 0.845), (0.05, 0.085, 0.872), (0.078, 0.02, 0.868), (0.06, -0.058, 0.835), (0.022, -0.085, 0.808)],
        [(-0.012, 0.118, 0.845), (-0.06, 0.085, 0.865), (-0.088, 0.015, 0.846), (-0.082, -0.06, 0.76), (-0.075, -0.075, 0.67)],
    ]
    tied = lambda p: {"chest": 1.0}
    for path in hoses:
        model.add(tube(curve(path, 5), 0.0058, 8), "#17191b", tied, "soft", sharp=80)
    # The regulator rests under the chin, held by a cord.
    model.add(lathe([(0.0, 0.0), (0.019, 0.001), (0.021, 0.008), (0.016, 0.016), (0.0, 0.0175)], 16).moved(mouth, (82, 0, 0)), lambda p: linear("#2fb8ab") if (p - mouth - Vector((0, -0.016, 0.002))).length < 0.0105 else linear("#1b1e20"), "chest", "soft")
    model.add(box(0.03, 0.016, 0.008).moved(mouth + Vector((0, -0.004, -0.018))), "#1b1e20", "chest", "soft", bevel=0.003)
    gauge = Vector((-0.075, -0.082, 0.655))
    model.add(lathe([(0.0, 0.0), (0.0165, 0.0), (0.0165, 0.01), (0.014, 0.013), (0.0, 0.013)], 14).moved(gauge, (80, 0, 0)), lambda p: linear("#dff3ee") if p.y < gauge.y - 0.0115 else linear("#1b1e20"), "chest", "soft")
    helmet(model, "#1f2a2e", "#e0b02c", lamps="sides", stripe="#43d6c2")
    # The mask, pushed up on the helmet.
    brow = Vector((0, -0.061, 0.984))
    frame, glass = [], []
    for index in range(20):
        a = index / 20 * TAU
        x, z = math.cos(a) * 0.036 * (1 + 0.1 * math.cos(2 * a)), math.sin(a) * 0.019 * (1 + 0.08 * math.cos(4 * a))
        if z < 0 and abs(x) < 0.011:
            z += 0.0065
        frame.append(Vector((x, 0.018 * (x / 0.036) ** 2, z)))
    skirt = loft([[p * 0.96 + Vector((0, 0.014, 0)) for p in frame], [p * 1.02 for p in frame], [p * 1.03 + Vector((0, -0.009, 0)) for p in frame], [p * 0.84 + Vector((0, -0.01, 0)) for p in frame]], False, False)
    tilt = (-26, 0, 0)
    model.add(skirt.moved(brow, tilt), "#35c9b8", "head", "soft")
    model.add(loft([[p * 0.86 + Vector((0, -0.0065, 0)) for p in frame], [p * 0.3 + Vector((0, -0.0085, 0)) for p in frame]], False, True).moved(brow, tilt), "#8fd8e6", "head", "metal", sharp=70)
    strap = [(0.037, -0.045, 0.984), (0.061, 0.005, 0.975), (0.045, 0.06, 0.966), (0.0, 0.082, 0.962), (-0.045, 0.06, 0.966), (-0.061, 0.005, 0.975), (-0.037, -0.045, 0.984)]
    model.add(tube(curve(strap, 4), (0.002, 0.006), 6), "#1b1e20", "head", "soft", sharp=80)
    # The reel: its line is the way home.
    model.add(tube([GRIP + Vector((0, 0.04, 0)), GRIP + Vector((0, -0.07, 0))], 0.0095, 10), "#1b1e20", "tool", "soft")
    hub = GRIP + Vector((0, -0.1, -0.006))
    wheel = lathe([(0.0, -0.014), (0.036, -0.014), (0.036, -0.0105), (0.026, -0.009), (0.028, 0.0), (0.026, 0.009), (0.036, 0.0105), (0.036, 0.014), (0.0, 0.014)], 20)
    model.add(wheel.moved(hub, (0, 90, 0)), lambda p: linear("#f2e63c") if abs(p.x - hub.x) < 0.0102 else linear("#1f8f88"), "tool", "soft")
    model.add(tube([hub + Vector((0.016, 0, 0)), hub + Vector((0.026, 0, 0.022)), hub + Vector((0.04, 0, 0.022))], 0.0042, 6), STEEL, "tool", "metal")


def _engineer(dress, look):
    """Makes a way where there is none: a drill, three charges, and what sets them off."""
    model = dress.model
    _suit(dress, "#a8502a", "#2c2b2b", wear=1.0)
    # The vest, over the suit, and its pockets.
    body = dress.body
    vest = [index for index, p in enumerate(body.points) if 0.622 < p[2] < 0.84 and abs(p[0]) < 0.088 * 1.12 + 0.008 and body.ties[index].get("arm.L", 0) + body.ties[index].get("arm.R", 0) < 0.45]
    kept = {old: new for new, old in enumerate(vest)}
    faces = [tuple(kept[i] for i in face) for face in body.faces if all(i in kept for i in face)]
    points = [Vector(body.points[i]) + Vector(body.normals[i]) * 0.0065 for i in vest]
    model.take(points, faces, [body.normals[i] for i in vest], muddy(Each(lambda p: blend(np.tile(np.array(linear("#3d4247")), (len(p), 1)), linear("#c9cfcf"), np.abs(p[:, 2] - 0.7) < 0.0075)), 0.5), [body.ties[i] for i in vest])
    for x, z, wide, tall in ((0.05, 0.742, 0.042, 0.04), (0.052, 0.658, 0.05, 0.046), (-0.052, 0.658, 0.05, 0.046)):
        at, out = body.skin((x, -0.2, z))
        turn = [0, 0, math.degrees(math.atan2(out.x, -out.y))]
        model.add(box(wide, 0.019, tall).moved(at + out * 0.014, turn), "#33383d", "chest" if z > 0.7 else "spine", bevel=0.0045)
        model.add(box(wide + 0.003, 0.021, tall * 0.34).moved(at + out * 0.0145 + Vector((0, 0, tall * 0.36)), turn), "#272b2f", "chest" if z > 0.7 else "spine", bevel=0.003)
    for x in (0.042, 0.054):
        at, out = body.skin((x, -0.2, 0.765))
        model.add(tube([at + out * 0.015, at + out * 0.016 + Vector((0, 0, 0.034))], 0.0036, 6), "#d8b13c" if x < 0.05 else "#c23a2e", "chest", "soft")
    # The detonator, its light on.
    box_at, out = body.skin((-0.05, -0.2, 0.745))
    box_at = box_at + out * 0.018
    model.add(box(0.036, 0.022, 0.05).moved(box_at, (-6, 0, 0)), "#d8b13c", "chest", "soft", bevel=0.003)
    model.add(box(0.026, 0.003, 0.014).moved(box_at + Vector((0, -0.0115, 0.01)), (-6, 0, 0)), "#1b1d1f", "chest", "soft")
    model.add(ball(0.0048, 8, 6).moved(box_at + Vector((-0.008, -0.0125, -0.01))), "#ff5238", "chest", "ember")
    model.add(tube([box_at + Vector((-0.012, 0, 0.022)), box_at + Vector((-0.013, 0.002, 0.07))], [0.0022, 0.0014], 6), "#111315", "chest", "soft")
    dress.belt((0, 0.006, 0.588), 0.025, "#4a3526", thick=0.006)
    model.add(box(0.03, 0.006, 0.024).moved(body.around((0, 0.006, 0.588), (0, -1, 0)) + Vector((0, -0.009, 0))), STEEL, "hips", "metal", bevel=0.002)
    for index in range(3):
        # Three charges, as the rules give.
        a = -0.35 + index * 0.42
        way = Vector((math.cos(a), math.sin(a), 0))
        at = body.around((0, 0.006, 0.57), way) + way * 0.021
        stick = lathe([(0.0, -0.045), (0.0125, -0.045), (0.0138, -0.043), (0.0138, 0.043), (0.0125, 0.045), (0.0, 0.045)], 12)
        model.add(stick.moved(at - Vector((0, 0, 0.012))), lambda p, at=at: linear("#22262a") if abs(p.z - at.z + 0.012) < 0.0105 else linear("#c8382b"), "gear.L", "soft")
        model.add(tube(curve([at + Vector((0, 0, 0.032)), at + Vector((0.004, 0, 0.046)), at + way * 0.012 + Vector((0, 0, 0.05)), at + way * 0.016 + Vector((0, 0, 0.034))], 3), 0.0016, 5), "#e8c23c", "gear.L")
    wire = body.around((0, 0.006, 0.57), (-1, 0.15, 0)) + Vector((-0.016, 0, -0.03))
    model.add(loft([ring((0, 0, d), r, r, 16) for d, r in ((-0.011, 0.012), (-0.011, 0.031), (-0.006, 0.026), (0.006, 0.026), (0.011, 0.031), (0.011, 0.012))]).moved(wire, (0, 90, 0)), lambda p: linear("#e8c23c") if abs(p.x - wire.x) < 0.0062 else linear("#22262a"), "gear.R", "soft")
    dress.kitbag("#54483a", "#e0835a", tall=0.21, wide=0.06)
    helmet(model, "#d9631f", "#23272b", stripe="#e8e2d4")
    for k in (1, -1):
        # Ear defenders, for when it goes off.
        cup = lathe([(0.0, 0.0), (0.021, 0.0), (0.024, 0.006), (0.0235, 0.016), (0.016, 0.022), (0.0, 0.023)], 14)
        model.add(cup.moved((0.0475 * k, 0.008, 0.922), (0, 90 * k, 0), (1.15, 0.92, 1)), lambda p: linear("#1b1d1f") if abs(p.x) < 0.0535 else linear("#e0835a"), "head", "soft")
        model.add(tube([(0.063 * k, 0.008, 0.935), (0.0665 * k, 0.01, 0.962), (0.06 * k, 0.012, 0.99)], 0.0032, 6), STEEL, "head", "metal")
    # The drill, as it is held: the handle in the fist, the bit ahead.
    g = GRIP
    model.add(tube([g + Vector((0, 0.036, 0)), g + Vector((0, -0.036, 0))], (0.0105, 0.0125), 10), "#1b1d1f", "tool", "soft")
    for y in (0.044, -0.044):
        model.add(box(0.022, 0.016, 0.07).moved(g + Vector((0, y, 0.022))), "#e06a24", "tool", "soft", bevel=0.005)
    model.add(box(0.036, 0.12, 0.042).moved(g + Vector((0, -0.012, 0.06))), "#e06a24", "tool", "soft", bevel=0.009)
    model.add(box(0.034, 0.05, 0.03).moved(g + Vector((0, 0.03, -0.03))), "#22262a", "tool", "soft", bevel=0.004)
    nose = lathe([(0.02, 0.0), (0.02, 0.02), (0.0135, 0.034), (0.0135, 0.05), (0.01, 0.056)], 14)
    model.add(nose.moved(g + Vector((0, -0.07, 0.06)), (90, 0, 0)), "#2a2e32", "tool", "metal")
    model.add(tube([g + Vector((0, -0.122, 0.06)), g + Vector((0, -0.245, 0.06))], [0.0058, 0.005], 7), STEEL, "tool", "metal")


def _cross(model, at, turn, size, bone, patch="#1f9d55"):
    """The white cross on green of first aid."""
    plate = box(size, 0.002, size).moved(at, turn)
    model.add(plate, patch, bone, "soft", bevel=0.0008)
    for wide, tall in ((0.7, 0.24), (0.24, 0.7)):
        model.add(box(size * wide, 0.0042, size * tall).moved(at, turn), "#f4f6f0", bone, "soft")


def _rescuer(dress, look):
    """Brings everybody back: a bag of first aid, a stretcher, a mask against the spores."""
    model = dress.model
    _suit(dress, "#a9c11f", "#2b3a33", bands=SILVER, wear=0.55)
    ring_at = dress.harness("#a5d75b")
    dress.lanyards(ring_at, "#c8d4c0", "#3c9a3a")
    dress.rack(-1, [STEEL, "#8cc63e", STEEL])
    helmet(model, "#f0f0ea", "#2b2f34", stripe="#4fae3e")
    for k in (1, -1):
        _cross(model, Vector((0.0575 * k, 0.012, 0.972)), (0, 0, 90 + 0 * k), 0.021, "head")
    # The half-mask: two filters, a valve.
    cup = Vector((0, -0.05, 0.9))
    model.add(ball((0.021, 0.017, 0.022), 14, 9).moved(cup), "#2b2f33", "head", "soft")
    model.add(lathe([(0.0, 0.0), (0.0085, 0.0), (0.0085, 0.006), (0.0, 0.007)], 12).moved(cup + Vector((0, -0.0155, -0.004)), (84, 0, 0)), "#3e454a", "head", "soft")
    for k in (1, -1):
        out = lathe([(0.0, 0.0), (0.0125, 0.0), (0.0145, 0.003), (0.0145, 0.013), (0.0125, 0.016), (0.0, 0.016)], 14)
        model.add(out.moved(cup + Vector((0.0165 * k, -0.007, -0.003)), (62, 0, 52 * k)), lambda p, k=k: linear("#a5d75b") if (p - cup).length > 0.0295 else linear("#dfe4df"), "head", "soft")
        strap = [(0.019 * k, -0.046, 0.905), (0.04 * k, -0.018, 0.908), (0.05 * k, 0.02, 0.905), (0.03 * k, 0.055, 0.902), (0, 0.066, 0.902)]
        model.add(tube(curve(strap, 3), (0.0015, 0.004), 5), "#1b1d1f", "head", "soft", sharp=80)
    # The bag, and the stretcher rolled on top of it.
    bag = Vector((0, 0.124, 0.69))
    model.add(box(0.15, 0.086, 0.165).moved(bag), muddy("#c2392e", 0.4), "pack", bevel=0.018)
    model.add(box(0.116, 0.024, 0.085).moved(bag + Vector((0, 0.05, -0.025))), muddy("#a62e25", 0.4), "pack", bevel=0.009)
    _cross(model, bag + Vector((0, 0.0635, -0.025)), (0, 0, 180), 0.052, "pack")
    for x in (0.05, -0.05):
        model.add(box(0.014, 0.0905, 0.17).moved(bag + Vector((x, 0.0, 0))), SILVER, "pack", bevel=0.004)
    roll = bag + Vector((0, 0.012, 0.118))
    spiral = lathe([(0.0, -0.125), (0.03, -0.125), (0.034, -0.12), (0.034, 0.12), (0.03, 0.125), (0.0, 0.125)], 16)
    model.add(spiral.moved(roll, (0, 90, 0)), lambda p: linear("#8f3b12") if abs(p.x) > 0.121 and int((p - roll).yz.length * 260) % 2 else linear("#e0711f"), "pack", "soft")
    for k in (1, -1):
        model.add(loft([ring((0, 0, d), 0.0362, 0.0362, 16) for d in (-0.007, 0.007)], False, False).moved(roll + Vector((0.062 * k, 0, 0)), (0, 90, 0)), WEB, "pack")
        for dy in (0.012, -0.012):
            model.add(tube([roll + Vector((0.1 * k, dy, 0)), roll + Vector((0.148 * k, dy, 0))], 0.0055, 7), STEEL, "pack", "metal")
        dress.strap([(0.05 * k, 0.07, 0.8), (0.056 * k, 0.0, 0.86), (0.064 * k, -0.06, 0.79), (0.076 * k, -0.06, 0.7), (0.09 * k, 0.0, 0.64), (0.06 * k, 0.07, 0.62)], 0.016, "#7d2620", out=0.0045)
    # A lantern, to see what there is to heal.
    g = GRIP
    model.add(tube(curve([g + Vector((0, 0.03, -0.045)), g + Vector((0, 0.032, -0.012)), g + Vector((0, 0.02, 0)), g + Vector((0, -0.02, 0)), g + Vector((0, -0.032, -0.012)), g + Vector((0, -0.03, -0.045))], 3), 0.0045, 7), "#2b2f33", "tool", "soft", sharp=80)
    low = g + Vector((0, 0, -0.125))
    model.add(lathe([(0.026, 0.0), (0.028, 0.003), (0.028, 0.016), (0.024, 0.02)], 16).moved(low), "#4fae3e", "tool", "soft")
    model.add(lathe([(0.0215, 0.019), (0.0225, 0.04), (0.0215, 0.061)], 16).moved(low), "#fff6e0", "tool", "glow")
    model.add(lathe([(0.024, 0.06), (0.028, 0.063), (0.027, 0.074), (0.014, 0.082)], 16).moved(low), "#4fae3e", "tool", "soft")
    for index in range(4):
        a = index / 4 * TAU + 0.78
        model.add(tube([low + Vector((math.cos(a) * 0.0255, math.sin(a) * 0.0255, z)) for z in (0.014, 0.066)], 0.0022, 5), "#2b2f33", "tool", "soft")


def _biologist(dress, look):
    """Knows what lives down there: samples that glow, and a cry too high for us."""
    model = dress.model
    _suit(dress, "#6a4a86", "#26242e", wear=0.6)
    ring_at = dress.harness("#dc86dc")
    dress.lanyards(ring_at, "#b9a8c8", "#dc4fb8")
    helmet(model, "#cbb9dc", "#2b2733", stripe="#8a4fb0")
    # Tubes of samples across the chest, each with its own light.
    belt = dress.strap([(0.095, -0.03, 0.62), (0.055, -0.1, 0.665), (0.0, -0.11, 0.725), (-0.05, -0.08, 0.79), (-0.066, -0.01, 0.858), (-0.03, 0.09, 0.78), (0.05, 0.09, 0.68), (0.098, 0.03, 0.62)], 0.026, "#2a2732", out=0.0055)
    lights = ("#5ff2e0", "#7dff8a", "#5fb6ff", "#e67dff", "#5ff2e0")
    for index, light in enumerate(lights):
        at = belt[3 + index * 2 + index // 2]
        _, out = dress.body.skin(at)
        ahead = (belt[4 + index * 2 + index // 2] - at).normalized()
        up = out.cross(ahead).normalized()
        up = up if up.z > 0 else -up
        foot = at + out * 0.0125 - up * 0.021
        model.add(tube([foot, foot + up * 0.031], 0.0068, 9), light, dress.body.follow, "glow")
        model.add(tube([foot + up * 0.031, foot + up * 0.042], 0.0078, 9), "#15171a", dress.body.follow, "soft")
        model.add(tube([foot + up * 0.008 + out * 0.0005, foot + up * 0.014 + out * 0.0005], 0.0076, 9), "#3b3646", dress.body.follow)
    # A case on the back, with a jar where something grows.
    case = Vector((0, 0.118, 0.7))
    model.add(box(0.122, 0.072, 0.175).moved(case), muddy("#37323f", 0.4), "pack", "soft", bevel=0.012)
    for z in (-0.05, 0.035):
        model.add(box(0.126, 0.076, 0.009).moved(case + Vector((0, 0, z))), "#1e1b24", "pack", "soft", bevel=0.002)
    jar = case + Vector((0, 0.041, -0.03))
    model.add(lathe([(0.0, 0.0), (0.026, 0.0), (0.028, 0.004), (0.028, 0.052), (0.02, 0.06)], 16).moved(jar), lambda p: mix(linear("#1b6f78"), linear("#8afff0"), 0.5 + 0.5 * math.sin(p.z * 210 + p.x * 160)), "pack", "glow")
    model.add(lathe([(0.0265, 0.058), (0.0285, 0.06), (0.0285, 0.074), (0.0, 0.076)], 16).moved(jar), "#8a4fb0", "pack", "soft")
    for k in (1, -1):
        dress.strap([(0.045 * k, 0.07, 0.78), (0.056 * k, 0.0, 0.86), (0.066 * k, -0.055, 0.79), (0.078 * k, -0.055, 0.7), (0.088 * k, 0.0, 0.64), (0.05 * k, 0.07, 0.63)], 0.014, WEB, out=0.0035)
    # The emitter: a grip, a body, and a dish that throws the sound.
    g = GRIP
    model.add(tube([g + Vector((0, 0.045, 0)), g + Vector((0, -0.05, 0))], (0.0105, 0.012), 10), "#1b1d22", "tool", "soft")
    model.add(box(0.034, 0.07, 0.036).moved(g + Vector((0, -0.072, 0.0))), "#8a4fb0", "tool", "soft", bevel=0.007)
    model.add(box(0.02, 0.03, 0.003).moved(g + Vector((0, -0.07, 0.0185))), "#7df2ff", "tool", "glow")
    dish = [ring((0, 0, d), r, r, 20) for d, r in ((0.0, 0.01), (0.004, 0.022), (0.013, 0.038), (0.028, 0.051), (0.0285, 0.0485), (0.0155, 0.035), (0.0085, 0.02), (0.006, 0.004))]
    model.add(loft(dish).moved(g + Vector((0, -0.105, 0)), (90, 0, 0)), lambda p: linear("#d9d3e2") if p.y > g.y - 0.11 else linear("#b9a8cc"), "tool", "soft", sharp=50)
    model.add(tube([g + Vector((0, -0.11, 0)), g + Vector((0, -0.145, 0))], [0.0045, 0.0045], 7), "#1b1d22", "tool", "soft")
    model.add(ball(0.0085, 10, 7).moved(g + Vector((0, -0.147, 0))), "#e67dff", "tool", "glow")


LOOKS = {
    "guide": {"wear": _guide, "build": {"bust": True, "girth": 0.95, "shoulders": 0.95}, "face": {"skin": "#c98f6c", "hair": "#6b3318", "tail": True, "iris": "#3f6b4a", "fine": True}, "gloves": ("#3a3f45", "#8a6a3a"), "boots": "#2f3338"},
    "geologist": {"wear": _geologist, "build": {"girth": 1.0}, "face": {"skin": "#6f4630", "hair": "#17110f", "beard": "#1c1512"}, "gloves": ("#8a6a3f", "#6b4f2c"), "boots": "#3b3a30"},
    "diver": {"wear": _diver, "build": {"bust": True, "girth": 0.95, "shoulders": 0.95, "hips": 1.02, "tight": True}, "face": {"skin": "#d8a27e", "hair": "#d8d3c8", "hood": "#16262b", "brows": "#8d7a5c", "iris": "#3a6f8f", "fine": True}, "gloves": ("#16262b", "#1f8f88"), "boots": "#14181a"},
    "engineer": {"wear": _engineer, "build": {"girth": 1.12, "shoulders": 1.04}, "face": {"skin": "#cf9672", "hair": "#6e3a1d", "beard": "#8a4520"}, "gloves": ("#b98a3c", "#7d5a26"), "boots": "#4a3a2c"},
    "rescuer": {"wear": _rescuer, "build": {"girth": 1.03}, "face": {"skin": "#a8714f", "hair": "#241a15"}, "gloves": ("#2f6fb0", "#25588c"), "boots": "#2f3338"},
    "biologist": {"wear": _biologist, "build": {"bust": True, "girth": 0.93, "shoulders": 0.92, "hips": 1.03}, "face": {"skin": "#e2b294", "hair": "#2a1d2e", "tail": True, "fine": True}, "gloves": ("#3b3646", "#6a4a86"), "boots": "#33303a"},
}


def build(only=None, pictures=None):
    """The rig and the six figures. `pictures` is where what they wear gets drawn."""
    models = []
    for role, look in LOOKS.items():
        if only and role not in only:
            continue
        body = Body(look["build"])
        model = Model(role, drawn=True)
        dress = Dresser(model, body)
        look["wear"](dress, look)
        if not look["build"].get("tight"):
            dress.pads("#2a2e33", "#1d2024")
        dress.boots(look["boots"])
        head(model, **look["face"])
        gloves(model, *look["gloves"])
        paint.unwrap(model.pieces, model.details)
        figure = model.join()
        paint.pack(figure)
        paint.picture(figure, model.tones, os.path.join(pictures, f"explorers-{role}.webp"))
        models.append(figure)
    rig = rigs.build("explorer", {**BONES, **CARRIED})
    for model in models:
        rigs.bind(model, rig)
    return rig, models

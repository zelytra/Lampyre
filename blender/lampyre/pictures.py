"""The pictures of the menus: the cave seen from its edge, a portrait of each class, a rim of rock.

They are photographs of the models the game is played with, so the two never look apart.
"""

import math
import os
import random

import bpy
import numpy as np
from mathutils import Euler, Vector

from . import explorers, flora, moves, stage
from . import rig as rigs
from .kit import linear
from .paint import rough as clouds
from .paint import step
from .rooms import CLIFF, CREST
from .stone import BLUE, CYAN, Piece, broken, rocky, surface

POOL = 3.1


def _lamp(kind, at, color, power, size=0.3, towards=None, **more):
    lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", kind))
    lamp.data.energy, lamp.data.color = power, linear(color)
    if kind == "AREA":
        lamp.data.size = size
    else:
        lamp.data.shadow_soft_size = size
    for name, value in more.items():
        setattr(lamp.data, name, value)
    lamp.location = at
    # A lamp is not a thing to be seen in the water.
    lamp.visible_glossy = False
    if towards is not None:
        lamp.rotation_euler = (Vector(towards) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(lamp)
    return lamp


def _world(color, strength):
    scene = bpy.context.scene
    scene.world = scene.world or bpy.data.worlds.new("World")
    scene.world.use_nodes = True
    back = next(node for node in scene.world.node_tree.nodes if node.type == "BACKGROUND")
    back.inputs[0].default_value, back.inputs[1].default_value = (*linear(color), 1), strength


def _statue(rig, model, clip, frame, at, turn=0.0):
    """A figure stopped in the middle of a move, free of its skeleton."""
    rigs.show(rig, clip, frame)
    seen = model.evaluated_get(bpy.context.evaluated_depsgraph_get())
    statue = bpy.data.objects.new(model.name, bpy.data.meshes.new_from_object(seen))
    statue.location, statue.rotation_euler = at, (0, 0, turn)
    bpy.context.scene.collection.objects.link(statue)
    return statue


def _weather(scale, strength):
    """Gives the rock a grain to the camera: in the game a picture does it."""
    material = surface()
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    place, last = nodes.new("ShaderNodeTexCoord"), None
    for kind, size, much in (("ShaderNodeTexVoronoi", 1.6, 1.0), ("ShaderNodeTexNoise", 2.3, 0.9), ("ShaderNodeTexNoise", 11, 0.35)):
        texture, bump = nodes.new(kind), nodes.new("ShaderNodeBump")
        texture.inputs["Scale"].default_value = size * scale
        if kind.endswith("Voronoi"):
            texture.feature = "DISTANCE_TO_EDGE"
        else:
            texture.inputs["Detail"].default_value, texture.inputs["Roughness"].default_value = 9, 0.62
        bump.inputs["Strength"].default_value = much * strength
        bump.inputs["Distance"].default_value = 0.16 / scale
        links.new(place.outputs["Object"], texture.inputs["Vector"])
        links.new(texture.outputs[0], bump.inputs["Height"])
        if last:
            links.new(last.outputs[0], bump.inputs["Normal"])
        last = bump
    links.new(last.outputs[0], shader.inputs["Normal"])
    shader.inputs["Roughness"].default_value = 0.55


def _save(path, quality, grain=0.0, width=None, name=None):
    """Turns a photograph into a picture for the web, `width` across when it must be smaller."""
    from PIL import Image

    picture = Image.open(path)
    if width:
        picture = picture.resize((width, round(picture.height * width / picture.width)), Image.LANCZOS)
    if grain:
        # A little film grain: without it the dark falls into bands and squares.
        noise = np.random.default_rng(1).normal(0, grain, (picture.height, picture.width, 1))
        picture = Image.fromarray(np.clip(np.asarray(picture.convert("RGB")) + noise, 0, 255).astype(np.uint8))
    name = name or os.path.splitext(os.path.basename(path))[0]
    picture.save(os.path.join(os.path.dirname(path), name + ".webp"), quality=quality, method=6)
    picture.close()


# --- the cave


def _ice():
    """The ground of the chamber: a sheet of water that gives its own light, in patches."""
    material = bpy.data.materials.new("ice")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*linear("#0a2a3c"), 1)
    shader.inputs["Roughness"].default_value = 0.12
    place = nodes.new("ShaderNodeTexCoord")
    noise = nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value, noise.inputs["Detail"].default_value = 0.9, 7
    noise.inputs["Distortion"].default_value = 0.8
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[1].position = 0.36, 0.74
    ramp.color_ramp.elements[0].color = (*linear("#06324f"), 1)
    ramp.color_ramp.elements[1].color = (*linear("#3fb9dd"), 1)
    links.new(place.outputs["Object"], noise.inputs["Vector"])
    links.new(noise.outputs[0], ramp.inputs[0])
    links.new(ramp.outputs[0], shader.inputs["Emission Color"])
    shader.inputs["Emission Strength"].default_value = 0.9
    return material


def _haze(size, density):
    bpy.ops.mesh.primitive_cube_add(size=size, location=(0, 0, size / 2 - 1))
    air = bpy.context.active_object
    material = bpy.data.materials.new("haze")
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    nodes.clear()
    out, mist = nodes.new("ShaderNodeOutputMaterial"), nodes.new("ShaderNodeVolumeScatter")
    mist.inputs["Color"].default_value = (*linear("#9fd4ee"), 1)
    mist.inputs["Density"].default_value = density
    links.new(mist.outputs[0], out.inputs["Volume"])
    air.data.materials.append(material)


def _chamber():
    rough = random.Random(5)
    piece = Piece("chamber")
    colors = rocky(7, CLIFF, CREST, lush=0.25)
    across, deep = np.meshgrid(np.linspace(-9, 9, 190), np.linspace(-9, 8, 180))
    points = np.stack([across, deep, np.zeros_like(across)], axis=-1).reshape(-1, 3).astype(np.float32)
    far = np.hypot(points[:, 0], points[:, 1] * 1.05) + 0.35 * clouds(points, 0.9, 3, 3)
    points[:, 2] = -0.5 + 0.62 * step(POOL - 0.5, POOL + 0.35, far) + 0.16 * np.maximum(far - POOL - 0.4, 0)
    points[:, 2] += broken(points * 0.5, 9, 0.24, 0.06) * 1.6 + 0.1 * clouds(points, 1.6, 4, 4)
    piece.sheet(points.reshape(*across.shape, 3), *colors)
    # The cliffs at the back close over it.
    angle, high = np.meshgrid(np.radians(np.linspace(-25, 205, 230)), np.linspace(-0.4, 7.5, 90))
    wide = 6.3 + 0.9 * np.sin(angle * 3 + 1) + 0.5 * np.sin(angle * 7) - 0.055 * high**2
    wall = np.stack([np.cos(angle) * wide, np.sin(angle) * wide, high], axis=-1).reshape(-1, 3).astype(np.float32)
    out = broken(wall * 0.34, 21, 0.25, 0.1) * 5 + 0.45 * clouds(wall, 0.7, 8, 5)
    wall[:, :2] *= (1 - out / np.hypot(wall[:, 0], wall[:, 1]))[:, None]
    piece.sheet(wall.reshape(*angle.shape, 3), *colors)
    # Blocks all around the water, but where the team stands.
    for _ in range(190):
        a = rough.uniform(0, math.tau)
        r = POOL + 0.1 + rough.uniform(0, 1) ** 1.5 * 2.6
        x, y = math.cos(a) * r, math.sin(a) * r
        if y < -2.2 and abs(x - 0.2) < 2.7:
            continue
        size = rough.uniform(0.16, 0.62)
        piece.crag(rough, (x, y, 0.1 * (r - POOL) + size * 0.3), (size, size, size * rough.uniform(0.7, 1.3)), colors)
    for x, y, size in ((-0.9, 0.9, 0.3), (-0.5, 1.15, 0.2), (1.2, 0.5, 0.24), (0.5, -0.9, 0.17), (-1.6, -0.2, 0.2), (1.9, 1.5, 0.3)):
        piece.crag(rough, (x, y, -0.12), (size, size, size * 0.8), colors)
    # What the camera looks past.
    for x, y, z, size in ((-5.2, -4.6, 0.3, 1.2), (-4.3, -5.6, 0.0, 0.9), (-3.4, -4.7, 0.1, 0.6), (4.9, -4.6, 0.3, 1.2), (4.2, -5.6, 0.0, 0.8), (3.6, -4.5, 0.1, 0.5)):
        piece.crag(rough, (x, y, z), (size, size, size * 1.1), colors)
    lights = []
    for a, r, color, count in ((150, 4.1, CYAN, 7), (28, 4.0, CYAN, 6), (72, 4.7, BLUE, 6), (196, 4.0, CYAN, 5), (-18, 4.1, BLUE, 5)):
        x, y = math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r
        flora.cluster(piece, rough, (x, y, 0.28), color, count, 0.62, 0.34)
        lights.append(((x * 0.93, y * 0.93 - 0.15, 0.95), color))
    for index, a in enumerate((118, 48)):
        x, y = math.cos(math.radians(a)) * 4.4, math.sin(math.radians(a)) * 4.4
        flora.crystals(piece, rough, (x, y, 0.2), (-x / 4.4, -y / 4.4), "#7cc4ff", 7, 0.8 - 0.2 * index)
    piece.done(shade=0)
    for at, color in lights:
        _lamp("POINT", at, color, 70 if color == CYAN else 40, 0.25)
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=POOL + 1.2, fill_type="NGON", location=(0, 0, -0.16))
    bpy.context.active_object.data.materials.append(_ice())


TEAM = (
    # Who, doing what, where, and which way they look: 180 is towards the water.
    ("engineer", "Idle", 40, -1.75, -4.0, 158),
    ("geologist", "Idle", 110, -1.2, -3.7, 196),
    ("leader", "Read", 30, -0.62, -4.0, 176),
    ("scout", "Scan", 20, -0.08, -3.55, 190),
    ("bodyguard", "Idle", 60, 0.5, -3.95, 172),
    ("diver", "Idle", 70, 1.0, -3.6, 206),
    ("climber", "Idle", 140, 1.5, -4.0, 168),
    ("medic", "Idle", 20, 2.1, -3.75, 148),
)


def cave(folder, rig, models, draft=False):
    """The cover of the game: a team reaches the edge of a chamber that glows."""
    stage.use_graphics_card()
    _chamber()
    _weather(1.0, 0.8)
    for model in models:
        model.hide_set(True)
    by_name = {model.name: model for model in models}
    for who, clip, frame, x, y, turn in TEAM:
        angle = math.radians(turn)
        ground = bpy.context.scene.ray_cast(bpy.context.evaluated_depsgraph_get(), (x, y, 1.5), (0, 0, -1))[1].z
        _statue(rig, by_name[who], clip, frame, (x, y, ground), angle)
        ahead = Euler((0, 0, angle)).to_matrix() @ Vector((0, -1, 0))
        at = Vector((x, y, ground + 1.05)) + ahead * 0.2
        _lamp("SPOT", at, "#dff2ff", 420, 0.03, at + ahead * 3 + Vector((0, 0, 0.5)), spot_size=math.radians(22), spot_blend=0.7)
    for model in models:
        model.hide_render = True
    _lamp("AREA", (0, 1.5, 7), "#5fb4dc", 420, 6, (0, 0, 0))
    # Across the cliffs, to show how they are broken.
    _lamp("AREA", (6, -1, 5.5), "#3f9ad0", 520, 1.5, (-2.5, 5, 2.5))
    _world("#0d2f47", 0.45)
    _haze(26, 0.026)
    size = 0.3 if draft else 1
    samples = 40 if draft else 220
    # The widest screens are as large as they are wide: a picture that is stretched there is blurred.
    for name, at, look, wide, high, lens, smaller in (
        ("cave-wide", (-1.3, -10.6, 3.4), (-1.25, 0, 0.95), 3840, 2400, 34, 1920),
        ("cave-ultrawide", (-1.5, -10.4, 3.1), (-1.75, 0, 1.15), 3440, 1440, 30, None),
        ("cave-tall", (0.1, -11.4, 3.9), (0.1, 0, 0.1), 900, 1200, 38, None),
    ):
        path = os.path.join(folder, name + ".png")
        stage.shoot(path, at, look, round(wide * size), round(high * size), lens, samples)
        if smaller:
            _save(path, 80, 2.2, smaller, name)
            name += "-large"
        _save(path, 80, 2.2, name=name)


# --- the classes


# Each class caught at its trade: the move, the moment of it that tells the most, and how far to lift
# those who bend, for the eight heads to be about as high.
POSES = {
    "diver": ("Reel", 21, 0),
    "scout": ("Scan", 20, 0),
    "geologist": ("Strike", 10, 0),
    "engineer": ("Drill", 20, 0.08),
    "climber": ("Rig", 36, 0.1),
    "medic": ("Light", 12, 0),
    "bodyguard": ("Light", 12, 0),
    "leader": ("Point", 12, 0),
}


def portraits(folder, rig, models, draft=False):
    """Each class from the thighs up, lit by the cave, with nothing behind them."""
    stage.use_graphics_card()
    bpy.context.scene.render.film_transparent = True
    _world("#123349", 0.5)
    _lamp("AREA", (1.1, -1.9, 1.7), "#e4f4ff", 75, 0.7, (0, 0, 0.8))
    _lamp("AREA", (-1.5, -0.7, 0.4), "#35b6f0", 110, 0.9, (0, 0, 0.75))
    _lamp("AREA", (-0.5, 1.7, 1.7), "#7fdcff", 130, 0.8, (0, 0, 0.9))
    for model in models:
        model.hide_render = True
    for model in models:
        move, frame, lift = POSES[model.name]
        statue = _statue(rig, model, move, frame, (0, 0, lift), math.radians(20))
        path = os.path.join(folder, model.name + ".png")
        stage.shoot(path, (0, -3.1, 0.95), (0, 0, 0.86), 200 if draft else 800, 160 if draft else 640, 131, 32 if draft else 128)
        _save(path, 82)
        bpy.data.objects.remove(statue)


# --- the rim of rock around the board


def rim(folder, draft=False):
    """A strip of broken rock, lit from the side of the board. It repeats along its length."""
    stage.use_graphics_card()
    scene = bpy.context.scene
    scene.render.film_transparent = True
    rough = random.Random(12)
    long, piece = 8.0, Piece("rim")
    colors = rocky(3, CLIFF, CREST, lush=0.1)
    for index in range(150):
        # Big blocks hold the strip, smaller ones break its edge.
        big = index < 60
        y = rough.uniform(0, long)
        x = rough.uniform(-0.95, -0.5) if big else rough.uniform(-0.75, -0.12)
        size = rough.uniform(0.34, 0.52) if big else rough.uniform(0.1, 0.24)
        seed = rough.random()
        for shift in (-long, 0, long):
            # The same block at both ends, for the strip to close on itself.
            piece.crag(random.Random(seed), (x - 0.18, y + shift, -0.3 if big else -0.35 * (x + 1)), (size, size * 1.15, size), colors)
    piece.done(shade=0)
    _weather(2.6, 0.7)
    _world("#123a55", 0.7)
    for shift in range(-1, 3):
        _lamp("AREA", (2.2, shift * 4 + 2, 1.0), "#7fd0f2", 170, 4, (-0.3, shift * 4 + 2, 0))
    camera = scene.camera or bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
    if not scene.camera:
        scene.collection.objects.link(camera)
        scene.camera = camera
    camera.data.type, camera.data.ortho_scale = "ORTHO", long
    path = os.path.join(folder, "rim.png")
    # Seen from straight above: `shoot` turns the camera so that the strip stands up.
    stage.shoot(path, (-0.5, long / 2, 6), (-0.5, long / 2 + 1e-4, 0), 80 if draft else 160, 640 if draft else 1280, samples=32 if draft else 128)
    _save(path, 80)

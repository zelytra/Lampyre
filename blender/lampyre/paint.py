"""Paints a model on a picture, point by point: crisper than what its vertices can hold.

The colours are those its parts were given, worked out at each texel from where it is on the model,
with the shade of the folds baked in. A colour is a value, a function of a point, or an `Each`.
"""

import os

import bpy
import numpy as np
from mathutils import Vector

from .kit import linear, surface

EMPTY = -1


class Each:
    """A colour worked out for many points at once: an array of places in, an array of colours out."""

    def __init__(self, work):
        self.work = work


def rough(points, scale, seed=0, octaves=3):
    """Cloudy noise between about -1 and 1, the same for the same seed."""
    total, size = 0, 1.0
    for octave in range(octaves):
        at = points * scale * 2**octave + 37.7 * (seed + 1) + octave * 11.3
        base = np.floor(at).astype(np.int64)
        part = at - base
        part = part * part * (3 - 2 * part)
        value = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    weight = np.abs(1 - dx - part[:, 0]) * np.abs(1 - dy - part[:, 1]) * np.abs(1 - dz - part[:, 2])
                    mixed = (base[:, 0] + dx) * 73856093 ^ (base[:, 1] + dy) * 19349663 ^ (base[:, 2] + dz) * 83492791
                    mixed = (mixed ^ (mixed >> 13)) * 1274126177 & 0x7FFFFFFF
                    value = value + weight * ((mixed ^ (mixed >> 16)) & 0xFFFF) / 65535
        total = total + (value * 2 - 1) * size
        size *= 0.5
    return total / 1.3


def step(low, high, value):
    """smoothstep, for arrays."""
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def blend(under, over, much):
    """Lays a colour over others, as much as told at each point."""
    return under + (np.asarray(over) - under) * np.asarray(much)[..., None]


def unwrap(pieces, details):
    """Flattens the pieces, each at the detail it asks for. They are still to be packed together."""
    for piece, detail in zip(pieces, details):
        mesh = piece.data
        if not mesh.uv_layers:
            _only(piece)
            bpy.ops.object.mode_set(mode="EDIT")
            bpy.ops.mesh.select_all(action="SELECT")
            bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.0, scale_to_bounds=False)
            bpy.ops.object.mode_set(mode="OBJECT")
        layer = mesh.uv_layers.active
        layer.name = "UVMap"
        flat = np.empty(len(mesh.loops) * 2, np.float32)
        layer.uv.foreach_get("vector", flat)
        flat = flat.reshape(-1, 2)
        corners, places, _ = _triangles(mesh)
        a, b, c = (places[:, i] for i in range(3))
        solid = np.linalg.norm(np.cross(b - a, c - a), axis=1).sum()
        u, v, w = (flat[corners[:, i]] for i in range(3))
        drawn = np.abs((v - u)[:, 0] * (w - u)[:, 1] - (v - u)[:, 1] * (w - u)[:, 0]).sum()
        flat *= np.sqrt(solid / max(drawn, 1e-12)) * detail
        layer.uv.foreach_set("vector", flat.ravel())


def pack(model, margin=0.0025):
    _only(model)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, scale=True, margin_method="FRACTION", margin=margin, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def picture(model, tones, path, size=1024, strength=0.7, reach=0.14, quality=84):
    """Draws the picture of a model, and shows it on its surfaces."""
    mesh = model.data
    parts, places = _spread(mesh, size)
    color = np.zeros((size, size, 3), np.float32)
    for index, tone in enumerate(tones):
        here = parts == index
        if not here.any():
            continue
        color[here] = _tone(tone, places[here])
    shade = np.clip(1 - strength * (1 - _shade(model, size, reach)), 0, 1)[..., None]
    # The shade leans to blue, as the light of the cave does.
    color = color * (shade * np.array([1, 0.97, 0.9]) + np.array([0, 0.03, 0.1]) * (shade > 0))
    color = _bleed(color, parts != EMPTY)
    seen = np.where(color <= 0.0031308, color * 12.92, 1.055 * np.power(np.maximum(color, 1e-6), 1 / 2.4) - 0.055)
    from PIL import Image

    flat = Image.fromarray((np.clip(seen, 0, 1)[::-1] * 255 + 0.5).astype(np.uint8))
    os.makedirs(os.path.dirname(path), exist_ok=True)
    flat.save(path, quality=quality, method=6)
    _show(model, bpy.data.images.load(path, check_existing=False))


def _tone(tone, points):
    if isinstance(tone, Each):
        return tone.work(points)
    if not callable(tone):
        return np.array(linear(tone) if isinstance(tone, str) else tone, np.float32)
    found = (tone(Vector(p)) for p in points.tolist())
    return np.array([linear(c) if isinstance(c, str) else c for c in found], np.float32)


def _only(thing):
    for other in bpy.context.selected_objects:
        other.select_set(False)
    thing.select_set(True)
    bpy.context.view_layer.objects.active = thing


def _triangles(mesh):
    """Its triangles: their corners, where these are, and the face each comes from."""
    mesh.calc_loop_triangles()
    count = len(mesh.loop_triangles)
    corners, points, faces = np.empty(count * 3, np.int32), np.empty(count * 3, np.int32), np.empty(count, np.int32)
    mesh.loop_triangles.foreach_get("loops", corners)
    mesh.loop_triangles.foreach_get("vertices", points)
    mesh.loop_triangles.foreach_get("polygon_index", faces)
    where = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", where)
    return corners.reshape(-1, 3), where.reshape(-1, 3)[points].reshape(-1, 3, 3), faces


def _spread(mesh, size):
    """For each texel, the part that it shows and the place of that part."""
    corners, places, faces = _triangles(mesh)
    flat = np.empty(len(mesh.loops) * 2, np.float32)
    mesh.uv_layers.active.uv.foreach_get("vector", flat)
    flat = flat.reshape(-1, 2)[corners] * size - 0.5
    owner = np.empty(len(mesh.polygons), np.int32)
    mesh.attributes["part"].data.foreach_get("value", owner)
    parts = np.full((size, size), EMPTY, np.int32)
    where = np.zeros((size, size, 3), np.float32)
    low = np.clip(np.floor(flat.min(axis=1)).astype(int), 0, size - 1)
    high = np.clip(np.ceil(flat.max(axis=1)).astype(int), 0, size - 1)
    for index in range(len(corners)):
        (ax, ay), (bx, by), (cx, cy) = flat[index]
        whole = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(whole) < 1e-9:
            continue
        x0, y0 = low[index]
        x1, y1 = high[index]
        y, x = np.mgrid[y0 : y1 + 1, x0 : x1 + 1]
        v = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / whole
        w = ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / whole
        # A little over the edge, for a texel to be drawn as soon as it is touched.
        slack = -0.75 * max(abs(cy - ay), abs(cx - ax), abs(by - ay), abs(bx - ax)) / abs(whole)
        inside = (v >= slack) & (w >= slack) & (1 - v - w >= slack)
        if not inside.any():
            continue
        v, w = v[inside][:, None], w[inside][:, None]
        a, b, c = places[index]
        rows, columns = y[inside], x[inside]
        parts[rows, columns] = owner[faces[index]]
        where[rows, columns] = a + (b - a) * v + (c - a) * w
    return parts, where


def _shade(model, size, reach):
    """How much of the sky each texel sees."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 48
    scene.world = scene.world or bpy.data.worlds.new("World")
    scene.world.light_settings.distance = reach
    image = bpy.data.images.new("shade", size, size, float_buffer=True, is_data=True)
    image.generated_color = (1, 1, 1, 1)
    others = [o for o in scene.objects if o is not model and o.type == "MESH" and not o.hide_render]
    for other in others:
        other.hide_render = True
    added = []
    for material in model.data.materials:
        node = material.node_tree.nodes.new("ShaderNodeTexImage")
        node.image = image
        material.node_tree.nodes.active = node
        added.append((material, node))
    _only(model)
    bpy.ops.object.bake(type="AO", margin=6, use_clear=False)
    for material, node in added:
        material.node_tree.nodes.remove(node)
    for other in others:
        other.hide_render = False
    pixels = np.empty(size * size * 4, np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(size, size, 4)[..., 0]


def _bleed(color, drawn, reach=8):
    """Carries the colours past the edges of what is drawn, so that no seam shows from afar."""
    color, drawn = color.copy(), drawn.copy()
    for _ in range(reach):
        total, count = np.zeros_like(color), np.zeros(drawn.shape, np.float32)
        for axis, way in ((0, 1), (0, -1), (1, 1), (1, -1)):
            there = np.roll(drawn, way, axis)
            total += np.roll(color, way, axis) * there[..., None]
            count += there
        new = ~drawn & (count > 0)
        color[new] = total[new] / count[new][:, None]
        drawn |= new
    color[~drawn] = color[drawn].mean(axis=0)
    return color


def undress(model):
    """Back to the surfaces that all models share: the web app puts the picture on by itself."""
    for slot in model.material_slots:
        slot.material = surface(slot.material.name.split(".")[0])


def _show(model, image):
    """Wears the picture. The surfaces are this model's own from here on."""
    for slot in model.material_slots:
        material = slot.material.copy()
        material.name = slot.material.name + "." + model.name
        nodes, links = material.node_tree.nodes, material.node_tree.links
        shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
        node = nodes.new("ShaderNodeTexImage")
        node.image = image
        links.new(node.outputs["Color"], shader.inputs["Base Color"])
        if shader.inputs["Emission Strength"].default_value > 0:
            links.new(node.outputs["Color"], shader.inputs["Emission Color"])
        slot.material = material

"""Living rock: broken, layered, damp, with what glows in the dark growing on it.

Every point of a piece of cave knows four things besides where it is. Its colour holds how much
mould creeps over it, in place of its opacity. Its texture coordinates are not places on a picture:
the first is 1 on rock, and half of how far the air moves it on anything else; the second is how
much light of its own it gives. `webapp/src/scene/stone.ts` reads them back.
"""

import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector

from .kit import bake_shade, chunk, hull, linear, triangles
from .paint import blend, rough, step

ROCK = "#245066"
DARK_ROCK = "#0f2236"
PALE_ROCK = "#63a3b8"
DEEP = "#03060a"
CYAN = "#5cd0ff"
BLUE = "#2f86ff"
VIOLET = "#a06bff"
GREEN = "#6dffb0"


def rgb(color):
    return np.array(linear(color) if isinstance(color, str) else color, np.float32)


def cells(x, y, z, count, seed, low, high, stretch=(1, 1, 1)):
    """Blocks that the rock breaks into: which one each point is in, and how far from a crack."""
    random = np.random.default_rng(seed)
    low, high = np.array(low, np.float32), np.array(high, np.float32)
    seeds = (random.uniform(size=(count, 3)) * (high - low) + low).astype(np.float32)
    first = np.full(np.broadcast(x, y, z).shape, 9.0, np.float32)
    second = first.copy()
    owner = np.zeros(first.shape, np.int32)
    for index, (a, b, c) in enumerate(seeds):
        far = np.sqrt(((x - a) * stretch[0]) ** 2 + ((y - b) * stretch[1]) ** 2 + ((z - c) * stretch[2]) ** 2)
        closer = far < first
        second = np.where(closer, first, np.minimum(second, far))
        owner = np.where(closer, index, owner)
        first = np.where(closer, far, first)
    return random.uniform(-1, 1, count).astype(np.float32)[owner], second - first


def broken(points, seed, size=0.24, deep=0.05):
    """How far each point of a rock face stands out: blocks, the layers they lie in, and grit."""
    low, high = points.min(axis=0) - 0.1, points.max(axis=0) + 0.1
    count = int(np.clip(np.prod(np.maximum(high - low, size)) / size**3, 6, 90))
    bent = points + 0.05 * np.stack([rough(points, 3.1, seed + i, 2) for i in range(3)], axis=1)
    offset, edge = cells(*bent.T, count, seed, low, high, (1, 1, 1.4))
    layer = np.floor(points[:, 2] / 0.13 + 0.7 * rough(points, 1.3, seed + 5, 2)).astype(int)
    layers = np.random.default_rng(seed + 6).uniform(-1, 1, 64)[layer % 64]
    return offset * deep * step(0, 0.05, edge) + layers * deep * 0.45 + rough(points, 6.5, seed + 7, 2) * deep * 0.4


class Piece:
    """A piece of the cave, made of parts that are joined at the end."""

    def __init__(self, name):
        self.name, self.parts, self.lamps = name, [], []

    def lay(self, points, faces, color, mould=0, sway=0, glow=0, sharp=42, most=None, rock=False, longest=None):
        """Adds a mesh. What its points know is a value for all, or one for each.

        `rock` parts take the light of what glows around them.
        """
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(p) for p in points], [], [tuple(f) for f in faces])
        mesh.update()
        thing = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(thing)
        if most and triangles(thing) > most:
            bpy.context.view_layer.objects.active = thing
            modifier = thing.modifiers.new("light", "DECIMATE")
            modifier.ratio = most / triangles(thing)
            bpy.ops.object.modifier_apply(modifier=modifier.name)
            longest = 0.2
        if longest:
            _even(mesh, longest)
        where = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", where)
        where = where.reshape(-1, 3)
        facing = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("normal", facing)
        facing = facing.reshape(-1, 3)
        known = [value(where, facing) if callable(value) else value for value in (color, mould, sway, glow)]
        paint = np.empty((len(where), 4), np.float32)
        paint[:, :3] = rgb(known[0]) if isinstance(known[0], (str, tuple)) else known[0]
        paint[:, 3] = known[1]
        living = np.empty((len(where), 3), np.float32)
        living[:, 0], living[:, 1], living[:, 2] = known[2], known[3], float(rock)
        mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT").data.foreach_set("color", paint.ravel())
        mesh.attributes.new("Living", "FLOAT_VECTOR", "POINT").data.foreach_set("vector", living.ravel())
        bpy.context.view_layer.objects.active = thing
        for other in bpy.context.selected_objects:
            other.select_set(False)
        thing.select_set(True)
        bpy.ops.object.shade_smooth_by_angle(angle=np.radians(sharp))
        self.parts.append(thing)
        return thing

    def add(self, part, color, **known):
        """Adds a shape of the kit. Colours may be functions of a point, as they are there."""
        if callable(color):
            single = color
            color = lambda at, _: np.array([rgb(single(Vector(p))) for p in at.tolist()], np.float32)  # noqa: E731
        for name in ("mould", "sway", "glow"):
            if callable(known.get(name)):
                alone = known[name]
                known[name] = lambda at, _, f=alone: np.array([f(Vector(p)) for p in at.tolist()], np.float32)
        return self.lay(part.points, part.faces, color, **known)

    def sheet(self, rows, color, mould=0, sharp=34):
        """Adds a face of rock given by its rows of points, from the lowest to the highest."""
        rows = np.asarray(rows, np.float32)
        high, wide = rows.shape[:2]
        points = rows.reshape(-1, 3)
        faces = []
        for row in range(high - 1):
            for column in range(wide - 1):
                a, b = row * wide + column, row * wide + column + 1
                c, d = b + wide, a + wide
                # Cut along the shorter way: a ledge stays a ledge.
                if np.linalg.norm(points[a] - points[c]) < np.linalg.norm(points[b] - points[d]):
                    faces += [(a, b, c), (a, c, d)]
                else:
                    faces += [(a, b, d), (b, c, d)]
        return self.lay(points, faces, color, mould, sharp=sharp, rock=True)

    def crag(self, rough, at, size, colors, lean=18, within=None):
        """A broken block that stands by itself. `within` may hold it back, out of a way through."""
        part = chunk(rough, size, 17).moved(at, (rough.uniform(-lean, lean), rough.uniform(-lean, lean), rough.uniform(0, 360)))
        points = np.array([tuple(p) for p in part.points], np.float32)
        part = hull([Vector(p) for p in (within(points) if within else points).tolist()])
        color, mould = colors
        return self.lay(part.points, part.faces, color, mould, sharp=24, rock=True, longest=0.16)

    def lamp(self, at, color, power):
        """Something that glows here: the rock around will show it."""
        self.lamps.append((np.array(at, np.float32), rgb(color), power))

    def done(self, shade=0.75, reach=0.3, among=()):
        """Joins the parts, then bakes the shade and the light."""
        for other in bpy.context.selected_objects:
            other.select_set(False)
        for part in self.parts:
            part.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]
        bpy.ops.object.join()
        thing = bpy.context.view_layer.objects.active
        thing.name = thing.data.name = self.name
        thing.data.materials.clear()
        thing.data.materials.append(surface())
        if shade:
            bake_shade(thing, strength=shade, reach=reach, samples=48, among=among)
        mesh = thing.data
        count = len(mesh.vertices)
        where, facing, living = (np.empty(count * 3, np.float32) for _ in range(3))
        mesh.vertices.foreach_get("co", where)
        mesh.vertices.foreach_get("normal", facing)
        mesh.attributes["Living"].data.foreach_get("vector", living)
        where, facing, living = (a.reshape(-1, 3) for a in (where, facing, living))
        paint = np.empty(count * 4, np.float32)
        mesh.color_attributes["Color"].data.foreach_get("color", paint)
        paint = paint.reshape(-1, 4)
        self._light(where, facing, living, paint)
        mesh.color_attributes["Color"].data.foreach_set("color", np.clip(paint, 0, 1).ravel())
        corner = np.empty(len(mesh.loops), np.int32)
        mesh.loops.foreach_get("vertex_index", corner)
        known = np.stack([np.where(living[:, 2] > 0.5, 1, living[:, 0] * 0.5), 1 - living[:, 1]], axis=1)
        mesh.attributes.remove(mesh.attributes["Living"])
        # The export turns the second one over.
        mesh.uv_layers.new(name="Living").uv.foreach_set("vector", np.clip(known, 0, 1)[corner].astype(np.float32).ravel())
        return thing

    def _light(self, where, facing, living, paint):
        rock = living[:, 2] > 0.5
        total = np.zeros((rock.sum(), 3), np.float32)
        for at, color, power in self.lamps:
            way = at - where[rock]
            far = np.linalg.norm(way, axis=1)
            lit = np.clip((way * facing[rock]).sum(axis=1) / np.maximum(far, 1e-4), 0, 1) * 0.8 + 0.2
            total += (lit * power * np.clip(1 - far / 0.8, 0, 1) ** 2 / (1 + 14 * far**2))[:, None] * color
        much = total.max(axis=1)
        hue = total / np.maximum(much, 1e-5)[:, None]
        much = np.minimum(much, 1)
        paint[rock, :3] = blend(paint[rock, :3], hue * 0.6, much * 0.6)
        living[rock, 1] = np.maximum(living[rock, 1], much * 0.36)


def _even(mesh, longest):
    """Splits the long edges: a colour given to far points would spread in straight-edged patches."""
    work = bmesh.new()
    work.from_mesh(mesh)
    for _ in range(2):
        long = [edge for edge in work.edges if edge.calc_length() > longest]
        bmesh.ops.subdivide_edges(work, edges=long, cuts=1)
        bmesh.ops.triangulate(work, faces=work.faces)
    work.to_mesh(mesh)
    work.free()


def surface():
    """One surface for the whole cave. Here it is only for looking: the scene has its own."""
    material = bpy.data.materials.get("cave")
    if material:
        return material
    material = bpy.data.materials.new("cave")
    material.use_nodes = True
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.8
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Color"
    links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    living = nodes.new("ShaderNodeUVMap")
    living.uv_map = "Living"
    split = nodes.new("ShaderNodeSeparateXYZ")
    links.new(living.outputs["UV"], split.inputs[0])
    strong = nodes.new("ShaderNodeMath")
    strong.operation, strong.inputs[0].default_value = "SUBTRACT", 1.0
    links.new(split.outputs[1], strong.inputs[1])
    links.new(paint.outputs["Color"], shader.inputs["Emission Color"])
    links.new(strong.outputs[0], shader.inputs["Emission Strength"])
    return material


def rocky(seed, base=ROCK, top=PALE_ROCK, floor=0.0, mould=CYAN, lush=0.5):
    """The colours of bare rock: pale where it is worn, dark below, tinted where mould spreads.

    Gives two functions, for the colour and for the mould.
    """
    low, high, black, tint = rgb(base), rgb(top), rgb(DEEP), rgb(mould)

    def spread(p):
        patch = rough(p, 1.7, seed + 20, 3)
        return step(0.2 - lush, 1.3 - lush, patch + 0.5)

    def color(p, facing):
        tone = np.tile(low, (len(p), 1)) * (1 + 0.3 * rough(p, 2.6, seed, 3) + 0.16 * rough(p * [1, 1, 5], 5, seed + 1, 2))[:, None]
        up = step(0.45, 0.95, facing[:, 2])
        tone = blend(tone, high, up * step(floor + 0.03, floor + 0.5, p[:, 2]) * 0.6)
        tone = blend(tone, tint * 0.25, spread(p) * 0.3)
        return blend(tone, black, step(-0.1, -0.62, p[:, 2])).astype(np.float32)

    return color, lambda p, _: spread(p) * step(-0.6, -0.1, p[:, 2])


def grain(path, size=512, seed=3):
    """Draws the grain of the rock, which repeats without a seam: two slopes, then the height."""
    line = np.arange(size, dtype=np.float32) / size
    x, y = np.meshgrid(line, line)
    random = np.random.default_rng(seed)

    def cloud(cells, octaves):
        total, much = 0, 1.0
        for _ in range(octaves):
            lattice = random.uniform(-1, 1, (cells, cells)).astype(np.float32)
            a, b = x * cells, y * cells
            i, j = a.astype(int), b.astype(int)
            s, t = ((f * f * (3 - 2 * f)) for f in (a - i, b - j))
            i2, j2 = (i + 1) % cells, (j + 1) % cells
            total = total + much * ((lattice[j, i] * (1 - s) + lattice[j, i2] * s) * (1 - t) + (lattice[j2, i] * (1 - s) + lattice[j2, i2] * s) * t)
            cells, much = cells * 2, much * 0.55
        return total

    def cracks(count, bend):
        first = np.full_like(x, 9)
        second = first.copy()
        u, v = x + cloud(5, 3) * bend, y + cloud(5, 3) * bend
        for a, b in random.uniform(size=(count, 2)):
            dx, dy = np.abs(u - a) % 1, np.abs(v - b) % 1
            far = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
            second = np.where(far < first, first, np.minimum(second, far))
            first = np.minimum(first, far)
        return step(0.0, 0.05, second - first)

    height = 0.42 * cloud(4, 7) + 0.2 * cracks(13, 0.07) * step(-0.5, 0.4, cloud(3, 2)) + 0.16 * cracks(70, 0.04) + 0.14 * cloud(48, 3)
    # Small pits, as damp rock has.
    height -= 0.3 * step(0.45, 0.9, cloud(28, 2))
    height = (height - height.min()) / (height.max() - height.min())
    slopes = [(np.roll(height, -1, axis) - np.roll(height, 1, axis)) * size * 0.011 for axis in (1, 0)]
    flat = np.clip(np.stack([0.5 - slopes[0], 0.5 - slopes[1], height], axis=-1), 0, 1)

    from PIL import Image

    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray((flat * 255 + 0.5).astype(np.uint8)).save(path, quality=84, method=6)

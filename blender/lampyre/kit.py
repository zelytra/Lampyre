"""What every model is made with: shapes, colours, skinning, baked shade and export."""

import math
import os

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

TAU = math.pi * 2


def linear(hex_color):
    """A web colour as the linear values that vertex colours are stored in."""
    channels = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels)


def mix(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def smoothstep(low, high, value):
    t = min(1.0, max(0.0, (value - low) / (high - low)))
    return t * t * (3 - 2 * t)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


# Few of them, as each costs a model a draw call: colours live in the vertices.
SURFACES = {
    "matte": {"roughness": 0.85, "metallic": 0.0},
    "metal": {"roughness": 0.32, "metallic": 0.85},
    "ember": {"roughness": 0.4, "metallic": 0.0, "emission": "#ff7a52", "strength": 3.0},
    "shell": {"roughness": 0.38, "metallic": 0.25},
    # Rubber, moulded plastic, wet skin.
    "soft": {"roughness": 0.45, "metallic": 0.0},
    "glow": {"roughness": 0.4, "metallic": 0.0, "emission": "#ffb347", "strength": 2.4},
}


def surface(name):
    material = bpy.data.materials.get(name)
    if material:
        return material
    look = SURFACES[name]
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    material.use_backface_culling = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = next(node for node in nodes if node.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = look["roughness"]
    shader.inputs["Metallic"].default_value = look["metallic"]
    if "emission" in look:
        shader.inputs["Emission Color"].default_value = (*linear(look["emission"]), 1)
        shader.inputs["Emission Strength"].default_value = look["strength"]
    paint = nodes.new("ShaderNodeVertexColor")
    paint.layer_name = "Color"
    links.new(paint.outputs["Color"], shader.inputs["Base Color"])
    return material


class Part:
    """A piece of a model, before it is joined to the others.

    `flat` is how each face lies on a picture, corner by corner, for a shape that knows it.
    """

    def __init__(self, points, faces, flat=None):
        self.points = [Vector(p) for p in points]
        self.faces, self.flat = faces, flat

    def moved(self, at=(0, 0, 0), turn=(0, 0, 0), scale=1.0):
        size = (scale,) * 3 if isinstance(scale, (int, float)) else scale
        matrix = (
            Matrix.Translation(at)
            @ Euler([math.radians(a) for a in turn]).to_matrix().to_4x4()
            @ Matrix.Diagonal((*size, 1))
        )
        return Part([matrix @ p for p in self.points], self.faces, self.flat)

    def bent(self, move):
        """Every point through `move`, to wear, twist or bulge a shape."""
        return Part([move(p.copy()) for p in self.points], self.faces, self.flat)

    def mirrored(self):
        return Part([(-p.x, p.y, p.z) for p in self.points], [tuple(reversed(f)) for f in self.faces])

    def flipped(self):
        """Seen from inside."""
        flat = self.flat and [list(reversed(corners)) for corners in self.flat]
        return Part(self.points, [tuple(reversed(face)) for face in self.faces], flat)

    def __add__(self, other):
        shift = len(self.points)
        return Part(
            self.points + other.points,
            self.faces + [tuple(i + shift for i in face) for face in other.faces],
        )


def ring(at, rx, ry, count=12, ripple=None, tilt=(0, 0, 0)):
    """A closed loop of points, flat on the ground unless tilted."""
    turn = Euler([math.radians(a) for a in tilt]).to_matrix()
    points = []
    for index in range(count):
        angle = index / count * TAU
        swell = ripple(angle) if ripple else 1
        points.append(Vector(at) + turn @ Vector((math.cos(angle) * rx * swell, math.sin(angle) * ry * swell, 0)))
    return points


def loft(rings, cap_start=True, cap_end=True):
    """A skin stretched over loops of points, all of the same length."""
    count = len(rings[0])
    faces, flat = [], []
    # Unrolled like a label: as wide as the loops are long on average, one seam only.
    around = sum((loop[i] - loop[i - 1]).length for loop in rings for i in range(count)) / len(rings)
    up = 0.0
    for level in range(len(rings) - 1):
        climb = sum((rings[level + 1][i] - rings[level][i]).length for i in range(count)) / count
        for index in range(count):
            after = (index + 1) % count
            low, high = level * count, (level + 1) * count
            faces.append((low + index, low + after, high + after, high + index))
            left, right = index / count * around, (index + 1) / count * around
            flat.append([(left, up), (right, up), (right, up + climb), (left, up + climb)])
        up += climb
    points = [point for loop in rings for point in loop]
    for wanted, level in ((cap_start, 0), (cap_end, len(rings) - 1)):
        if not wanted:
            continue
        centre = sum(rings[level], Vector()) / count
        size = sum((p - centre).length for p in rings[level]) / count
        # A disc of its own, clear of the label.
        aside = Vector((-size * 1.1 - 1e-4, size + (0 if level == 0 else 2.2 * size + 1e-4)))
        tip = len(points)
        points.append(centre)
        for index in range(count):
            a, b = level * count + index, level * count + (index + 1) % count
            faces.append((tip, b, a) if level == 0 else (tip, a, b))
            turns = [index / count * TAU, (index + 1) / count * TAU]
            rim = [aside + Vector((math.cos(t), math.sin(t))) * size for t in turns]
            flat.append([tuple(q) for q in ((aside, rim[1], rim[0]) if level == 0 else (aside, rim[0], rim[1]))])
    return Part(points, faces, flat)


def tube(path, radii, count=8, cap=True):
    """A limb, a rope or a handle: round all along a path.

    `radii` is one size, a pair for an oval, or a list with either for each point.
    """
    points = [Vector(p) for p in path]
    sizes = radii if isinstance(radii, list) else [radii] * len(points)
    loops = []
    side = None
    for index, point in enumerate(points):
        ahead = points[min(index + 1, len(points) - 1)] - points[max(index - 1, 0)]
        ahead.normalize()
        if side is None:
            side = ahead.cross(Vector((0, 1, 0) if abs(ahead.y) < 0.9 else (1, 0, 0))).normalized()
        side = (side - ahead * side.dot(ahead)).normalized()
        across = ahead.cross(side)
        size = sizes[index]
        rx, ry = size if isinstance(size, tuple) else (size, size)
        loops.append(
            [
                point + side * math.cos(i / count * TAU) * rx + across * math.sin(i / count * TAU) * ry
                for i in range(count)
            ]
        )
    return loft(loops, cap, cap)


def ball(radius=1.0, segments=12, rings_count=8):
    size = radius if isinstance(radius, tuple) else (radius,) * 3
    loops = []
    for level in range(1, rings_count):
        angle = math.pi * level / rings_count
        z, out = -math.cos(angle), math.sin(angle)
        loops.append(ring((0, 0, z * size[2]), out * size[0], out * size[1], segments))
    shape = loft(loops, True, True)
    shape.points[-2].z = -size[2]
    shape.points[-1].z = size[2]
    return shape


def box(x, y, z):
    points = [(sx * x / 2, sy * y / 2, sz * z / 2) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
    faces = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    return Part(points, faces)


def hull(points):
    """The stone that holds all these points: flat faces and sharp edges, as broken rock has."""
    mesh = bmesh.new()
    for point in points:
        mesh.verts.new(point)
    found = bmesh.ops.convex_hull(mesh, input=mesh.verts)
    bmesh.ops.delete(mesh, geom=[v for v in found["geom_interior"] if isinstance(v, bmesh.types.BMVert)], context="VERTS")
    bmesh.ops.recalc_face_normals(mesh, faces=mesh.faces)
    mesh.verts.index_update()
    part = Part([v.co.copy() for v in mesh.verts], [tuple(v.index for v in face.verts) for face in mesh.faces])
    mesh.free()
    return part


def chunk(rough, size, count=13):
    """A broken stone around the origin. `size` is its half width along each axis."""
    size = size if isinstance(size, tuple) else (size,) * 3
    points = []
    for index in range(count):
        # Spread evenly over a ball, then shaken: no two are alike and none is thin.
        z = 1 - 2 * (index + 0.5) / count
        angle = index * 2.39996 + rough.uniform(-0.35, 0.35)
        out = math.sqrt(1 - z * z)
        far = rough.uniform(0.82, 1.12)
        points.append(Vector((math.cos(angle) * out * size[0], math.sin(angle) * out * size[1], z * size[2])) * far)
    return hull(points)


class Model:
    """The parts of one model. Each is painted and tied to its bones as it is added.

    `drawn` keeps the colours for a picture, see `paint`, instead of laying them on the vertices.
    """

    def __init__(self, name, drawn=False):
        self.name, self.drawn = name, drawn
        self.pieces, self.tones, self.details = [], [], []

    def _paint(self, mesh, color, detail):
        if self.drawn:
            self.tones.append(color)
            self.details.append(detail or (1.0 if callable(color) or hasattr(color, "work") else 0.5))
            return
        paint = mesh.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
        for index, point in enumerate(mesh.vertices):
            tone = color(point.co) if callable(color) else color
            paint.data[index].color = (*(linear(tone) if isinstance(tone, str) else tone), 1)

    def _keep(self, piece):
        if self.drawn:
            part = piece.data.attributes.new("part", "INT", "FACE")
            part.data.foreach_set("value", [len(self.pieces)] * len(piece.data.polygons))
        self.pieces.append(piece)
        return piece

    def add(self, part, color, bone=None, look="matte", smooth=0, bevel=0.0, thick=0.0, sharp=40, detail=0):
        """`color` and `bone` are one value for the whole part, or functions of a point."""
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(p) for p in part.points], [], part.faces)
        mesh.update()
        piece = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(piece)
        mesh.materials.append(surface(look))
        if self.drawn and part.flat:
            layer = mesh.uv_layers.new(name="UVMap")
            layer.uv.foreach_set("vector", [value for corners in part.flat for corner in corners for value in corner])
        self._paint(mesh, color, detail)
        for index, point in enumerate(part.points if bone else ()):
            ties = bone(point) if callable(bone) else {bone: 1.0}
            total = sum(ties.values())
            for name, weight in ties.items():
                if weight / total < 0.01:
                    continue
                group = piece.vertex_groups.get(name) or piece.vertex_groups.new(name=name)
                group.add([index], weight / total, "REPLACE")
        if thick:
            modifier = piece.modifiers.new("thick", "SOLIDIFY")
            modifier.thickness, modifier.offset = thick, -1
        if bevel:
            modifier = piece.modifiers.new("bevel", "BEVEL")
            modifier.width, modifier.segments, modifier.angle_limit = bevel, 1 if self.drawn else 2, math.radians(30)
        if smooth:
            modifier = piece.modifiers.new("smooth", "SUBSURF")
            modifier.levels = modifier.render_levels = smooth
        bpy.context.view_layer.objects.active = piece
        for other in bpy.context.selected_objects:
            other.select_set(False)
        piece.select_set(True)
        bpy.ops.object.convert(target="MESH")
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(sharp))
        return self._keep(piece)

    def take(self, points, faces, normals, color, ties, look="matte", detail=0):
        """Adds a mesh as it is, with normals of its own. `ties` gives the bones of each point."""
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([tuple(p) for p in points], [], faces)
        mesh.update()
        mesh.shade_smooth()
        piece = bpy.data.objects.new(self.name, mesh)
        bpy.context.scene.collection.objects.link(piece)
        mesh.materials.append(surface(look))
        self._paint(mesh, color, detail)
        for index in range(len(mesh.vertices)):
            total = sum(ties[index].values())
            for name, weight in ties[index].items():
                group = piece.vertex_groups.get(name) or piece.vertex_groups.new(name=name)
                group.add([index], weight / total, "REPLACE")
        mesh.normals_split_custom_set_from_vertices([tuple(n) for n in normals])
        return self._keep(piece)

    def join(self, most=None):
        for other in bpy.context.selected_objects:
            other.select_set(False)
        for piece in self.pieces:
            piece.select_set(True)
        bpy.context.view_layer.objects.active = self.pieces[0]
        bpy.ops.object.join()
        model = bpy.context.view_layer.objects.active
        model.name = model.data.name = self.name
        if most and triangles(model) > most:
            modifier = model.modifiers.new("light", "DECIMATE")
            modifier.ratio = most / triangles(model)
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        self.pieces = [model]
        return model


def triangles(model):
    return sum(len(face.vertices) - 2 for face in model.data.polygons)


def bake_shade(model, strength=0.75, reach=0.35, samples=64, among=()):
    """Darkens the folds and the undersides once and for all: soft shadows that cost nothing.

    The models of `among` cast their shade on it; any other is left out.
    """
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.world = scene.world or bpy.data.worlds.new("World")
    scene.world.light_settings.distance = reach
    mesh = model.data
    shade = mesh.color_attributes.new("Shade", "FLOAT_COLOR", "POINT")
    mesh.color_attributes.active_color = shade
    others = [o for o in scene.objects if o is not model and o.type == "MESH" and not o.hide_render and o not in among]
    for other in others:
        other.hide_render = True
    for other in bpy.context.selected_objects:
        other.select_set(False)
    model.select_set(True)
    bpy.context.view_layer.objects.active = model
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    for other in others:
        other.hide_render = False
    paint, shade = mesh.color_attributes["Color"], mesh.color_attributes["Shade"]
    for index in range(len(mesh.vertices)):
        light = 1 - strength * (1 - min(1.0, shade.data[index].color[0]))
        # The shade leans to blue, as the light of the cave does.
        r, g, b, rest = paint.data[index].color
        paint.data[index].color = (r * light, g * (light * 0.97 + 0.03), b * (light * 0.9 + 0.1), rest)
    mesh.color_attributes.remove(mesh.color_attributes["Shade"])
    mesh.color_attributes.active_color = mesh.color_attributes["Color"]


def export(path, objects, animated):
    for other in bpy.context.scene.objects:
        other.select_set(other in objects)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    options = {
        "filepath": path,
        "export_format": "GLB",
        "use_selection": True,
        "export_yup": True,
        "export_apply": False,
        "export_texcoords": True,
        "export_vertex_color": "ACTIVE",
        "export_animations": animated,
    }
    if animated:
        options |= {
            "export_animation_mode": "NLA_TRACKS",
            "export_force_sampling": True,
            "export_frame_step": 2,
            "export_optimize_animation_size": True,
            "export_skins": True,
            "export_all_influences": False,
            "export_rest_position_armature": True,
        }
    bpy.ops.export_scene.gltf(**options)

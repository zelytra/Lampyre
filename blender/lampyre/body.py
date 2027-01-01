"""The body of a caver, in their suit, gloves and boots: one unit tall, looking towards -y."""

import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

from . import rig as rigs
from .sculpt import Clay, near, ridge

SHOULDER, ELBOW, WRIST = (0.106, 0.006, 0.806), (0.152, 0.014, 0.636), (0.186, -0.016, 0.49)
KNUCKLE = (0.196, -0.03, 0.428)
HIP, KNEE, ANKLE = (0.05, 0.004, 0.515), (0.058, -0.006, 0.282), (0.062, 0.016, 0.052)
TOE = (0.07, -0.078, 0.014)


def _pair(name, parent, head, tail):
    both = {}
    for side, sign in ((".L", 1), (".R", -1)):
        owner = parent if parent in ("hips", "chest") else parent + side
        both[name + side] = (owner, (head[0] * sign, *head[1:]), (tail[0] * sign, *tail[1:]))
    return both


BONES = {
    "root": (None, (0, 0, 0), (0, 0, 0.12)),
    "hips": ("root", (0, 0.006, 0.525), (0, 0.004, 0.595)),
    "spine": ("hips", (0, 0.004, 0.595), (0, 0.006, 0.69)),
    "chest": ("spine", (0, 0.006, 0.69), (0, 0.014, 0.825)),
    "neck": ("chest", (0, 0.014, 0.825), (0, 0.006, 0.885)),
    "head": ("neck", (0, 0.006, 0.885), (0, 0.006, 1.0)),
    **_pair("arm", "chest", SHOULDER, ELBOW),
    **_pair("fore", "arm", ELBOW, WRIST),
    **_pair("hand", "fore", WRIST, KNUCKLE),
    **_pair("leg", "hips", HIP, KNEE),
    **_pair("shin", "leg", KNEE, ANKLE),
    **_pair("foot", "shin", ANKLE, TOE),
}
# What swings or is carried. Not part of what the suit follows.
CARRIED = {
    "gear.L": ("hips", (0.1, 0, 0.575), (0.1, 0, 0.5)),
    "gear.R": ("hips", (-0.1, 0, 0.575), (-0.1, 0, 0.5)),
    "pack": ("chest", (0, 0.07, 0.79), (0, 0.1, 0.62)),
    "tool": ("hand.R", (-0.181, -0.03, 0.412), (-0.181, -0.13, 0.412)),
}


def _both(shape):
    """A shape on each side of the body."""
    return [shape(1), shape(-1)]


def _flip(at, sign):
    return (at[0] * sign, at[1], at[2])


class Body:
    """`build` is a dict: girth, chest, hips, shoulders (1 is average), `tight` for a wetsuit."""

    def __init__(self, build):
        self.build = build
        self._suit()
        self._weights()

    def _suit(self):
        b = self.build
        girth, tight = b.get("girth", 1), b.get("tight", False)
        broad, wide = b.get("shoulders", 1), b.get("hips", 1)
        clay = Clay((-0.26, -0.15, -0.01), (0.26, 0.14, 0.89), 0.0042)
        g = girth
        # The trunk.
        clay.add(clay.egg((0, 0.006, 0.535), (0.084 * wide * g, 0.064 * g, 0.062)), 0.02)
        clay.add(clay.egg((0, 0.002 - 0.006 * (g - 1) * 10, 0.61), (0.074 * g, 0.057 * g, 0.075)), 0.03)
        clay.add(clay.egg((0, 0.006, 0.715), (0.083 * broad * g, 0.062 * g, 0.1)), 0.03)
        if b.get("bust"):
            for s in _both(lambda k: clay.egg((0.034 * k, -0.034, 0.742), (0.038, 0.03, 0.036))):
                clay.add(s, 0.024)
        else:
            for s in _both(lambda k: clay.egg((0.036 * k, -0.034, 0.755), (0.042, 0.03, 0.036))):
                clay.add(s, 0.024)
        for s in _both(lambda k: clay.egg((0.04 * k, 0.034, 0.52), (0.046 * wide, 0.044, 0.05))):
            clay.add(s, 0.02)
        reach = SHOULDER[0] * broad
        for s in _both(lambda k: clay.limb((0.02 * k, 0.016, 0.826), ((reach - 0.008) * k, 0.01, 0.808), 0.034, 0.036)):
            clay.add(s, 0.02)
        clay.add(clay.limb((0, 0.016, 0.81), (0, 0.008, 0.862), 0.046, 0.038), 0.016)
        # Arms and legs.
        for k in (1, -1):
            shoulder, elbow, wrist = (reach * k, *SHOULDER[1:]), _flip(ELBOW, k), _flip(WRIST, k)
            clay.add(clay.limb(shoulder, elbow, 0.037 * g, 0.029 * g), 0.018)
            bulge = tuple(a + (w - a) * 0.28 for a, w in zip(elbow, wrist))
            clay.add(clay.limb(elbow, bulge, 0.029 * g, 0.0295 * g), 0.01)
            clay.add(clay.limb(bulge, wrist, 0.0295 * g, 0.0215 * g), 0.01)
            hip, knee, ankle = _flip(HIP, k), _flip(KNEE, k), _flip(ANKLE, k)
            clay.add(clay.limb((hip[0], hip[1], hip[2] - 0.01), knee, 0.057 * g * wide, 0.039 * g), 0.016)
            calf = (0.06 * k, 0.014, 0.2)
            clay.add(clay.limb(knee, calf, 0.039 * g, 0.0375 * g), 0.012)
            clay.add(clay.limb(calf, (ankle[0], ankle[1], 0.09), 0.0375 * g, 0.027), 0.012)
        self._folds(clay, tight)
        # Two legs, not a skirt: the cloth of one never melts into the other.
        gap = np.interp(clay.z, (0.3, 0.44, 0.468), (0.011, 0.0035, 0.0))
        clay.field = np.where(clay.z < 0.468, np.maximum(clay.field, gap - np.abs(clay.x)), clay.field)
        self._boots(clay, tight)
        self.clay = clay
        self.mesh = clay.mesh("suit", 3600 if not tight else 2800)
        data = self.mesh.data
        self.points = np.array([v.co for v in data.vertices], np.float32)
        self.faces = [tuple(p.vertices) for p in data.polygons]
        self.normals = clay.slope(self.points)
        self.tree = BVHTree.FromPolygons([v.co.copy() for v in data.vertices], self.faces)

    def _folds(self, clay, tight):
        """What cloth does where a body bends, and where a belt ties it."""
        x, y, z = clay.x, clay.y, clay.z
        side = np.abs(x)
        warp = clay.noise(38, 3)
        fine = clay.noise(75, 4)
        if tight:
            # Neoprene only creases behind the joints.
            much = 0
            for at, reach in ((ELBOW, 0.03), (KNEE, 0.034)):
                gone = np.sqrt((side - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)
                much = much + 0.0016 * near(gone, reach) * ridge(np.sin(z * 330 + warp * 2.2))
            clay.swell(much + 0.0012)
            return
        # Loose everywhere but at the shoulders, more where it hangs.
        loose = 0.006 + 0.0035 * np.clip((0.72 - z) / 0.3, 0, 1)
        much = loose + 0.0022 * warp + 0.0009 * fine
        for at, reach, rate, high in ((ELBOW, 0.05, 190, 0.0036), (KNEE, 0.055, 150, 0.0036)):
            gone = np.sqrt((side - at[0]) ** 2 + (y - at[1]) ** 2 + (z - at[2]) ** 2)
            much = much + high * near(gone, reach) * ridge(np.sin(z * rate + y * 60 + warp * 2.6))
        # Bunched above the boots and the gloves.
        much = much + 0.0048 * near(z - 0.212, 0.032) * (side < 0.13) * ridge(np.sin(z * 250 + warp * 2.4 + y * 30))
        cuff = np.sqrt((side - 0.178) ** 2 + (y + 0.01) ** 2 + (z - 0.525) ** 2)
        much = much + 0.0034 * near(cuff, 0.034) * ridge(np.sin(z * 290 + warp * 2.2))
        # Blousing over the belt, drag lines towards the crotch and the armpits.
        much = much + 0.008 * near(z - 0.632, 0.028) * (side < 0.11) * (0.6 + 0.4 * warp)
        much = much - 0.004 * near(z - 0.592, 0.014) * (side < 0.11)
        fork = np.sqrt(x**2 + (z - 0.49) ** 2)
        much = much + 0.0024 * near(fork - 0.055, 0.04) * ridge(np.sin(np.arctan2(z - 0.5, side + 0.03) * 6 + warp * 2.4))
        pit = np.sqrt((side - 0.082) ** 2 + (z - 0.755) ** 2)
        much = much + 0.002 * near(pit, 0.045) * ridge(np.sin((side * 0.8 + z) * 190 + warp * 2.6))
        clay.swell(much)

    def _boots(self, clay, tight):
        """Rubber boots, as most cavers wear: a shaft with a rim, a heel, a blunt toe."""
        boots = Clay((-0.14, -0.13, -0.005), (0.14, 0.08, 0.225), 0.0042)
        top = 0.12 if tight else 0.192
        for k in (1, -1):
            boots.add(boots.limb((0.06 * k, 0.015, top), (0.062 * k, 0.018, 0.08), 0.038 if not tight else 0.033, 0.031), 0.012)
            boots.add(boots.limb((0.062 * k, 0.022, 0.04), (0.066 * k, -0.03, 0.034), 0.031, 0.028), 0.016)
            boots.add(boots.limb((0.066 * k, -0.03, 0.032), (0.071 * k, -0.082, 0.026), 0.029, 0.024), 0.014)
            if not tight:
                ring = np.sqrt((boots.x - 0.06 * k) ** 2 + (boots.y - 0.015) ** 2) - 0.0385
                boots.add(np.maximum(ring, np.abs(boots.z - top + 0.006) - 0.006), 0.003)
        # Flat below, open above.
        boots.field = np.maximum(boots.field, -(boots.z - 0.004))
        boots.field = np.maximum(boots.field, boots.z - top)
        boots.swell(0.0009 * boots.noise(70, 9))
        self.boots = boots
        # The trousers stop inside the boots.
        clay.field = np.maximum(clay.field, -(clay.z - (top - 0.02)))

    def _weights(self):
        """Ties the suit to the bones as heat would spread from them."""
        rig = rigs.build("measure", BONES)
        for other in bpy.context.selected_objects:
            other.select_set(False)
        self.mesh.select_set(True)
        rig.select_set(True)
        rig.data.bones["root"].use_deform = False
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type="ARMATURE_AUTO")
        names = {g.index: g.name for g in self.mesh.vertex_groups}
        self.ties = []
        self.close = KDTree(len(self.mesh.data.vertices))
        for vertex in self.mesh.data.vertices:
            self.ties.append({names[g.group]: g.weight for g in vertex.groups if g.weight > 0.01} or {"hips": 1.0})
            self.close.insert(vertex.co, vertex.index)
        self.close.balance()
        bpy.data.objects.remove(rig)
        bpy.data.objects.remove(self.mesh)

    def follow(self, point):
        """The bones that the cloth nearest to a point follows."""
        total = {}
        for _, index, distance in self.close.find_n(point, 3):
            for name, weight in self.ties[index].items():
                total[name] = total.get(name, 0) + weight / (distance + 0.002)
        return total

    def skin(self, point, out=0.0):
        """The point of the suit nearest to a place, `out` above it, and which way is out."""
        at, normal, *_ = self.tree.find_nearest(Vector(point))
        normal = normal if (Vector(point) - at).dot(normal) >= 0 else normal
        return at + normal * out, normal

    def around(self, centre, way):
        """Where the suit is, from a place inside it, looking `way`."""
        way = Vector(way).normalized()
        at, *_ = self.tree.ray_cast(Vector(centre), way)
        return at if at else Vector(centre) + way * 0.08

"""Bodies as fields of distance: shapes that melt into each other, like clay, then become a mesh.

A field holds, for every point of a fine grid, how far it is from the surface: negative inside.
"""

import math

import bpy
import numpy as np
import openvdb
from mathutils import Vector


class Clay:
    """A block of clay between two corners, at a given grain."""

    def __init__(self, low, high, grain):
        self.low, self.grain = np.array(low, np.float32), grain
        counts = [int(math.ceil((b - a) / grain)) + 1 for a, b in zip(low, high)]
        axes = [self.low[i] + np.arange(counts[i], dtype=np.float32) * grain for i in range(3)]
        self.x, self.y, self.z = np.meshgrid(*axes, indexing="ij", sparse=True)
        self.field = np.full(counts, 1.0, np.float32)

    # --- shapes, as fields

    def limb(self, a, b, ra, rb, flat=1.0):
        """From a to b, as thick as ra then rb. `flat` squeezes it front to back."""
        a, b = np.array(a, np.float32), np.array(b, np.float32)
        d = b - a
        px, py, pz = self.x - a[0], self.y - a[1], self.z - a[2]
        t = np.clip((px * d[0] + py * d[1] + pz * d[2]) / float(d @ d), 0, 1)
        out = np.sqrt((px - t * d[0]) ** 2 + ((py - t * d[1]) / flat) ** 2 + (pz - t * d[2]) ** 2)
        return out - (ra + (rb - ra) * t)

    def egg(self, at, size, tip=0.0):
        """An ellipsoid. `tip` leans it forward, in degrees."""
        px, py, pz = self.x - at[0], self.y - at[1], self.z - at[2]
        if tip:
            c, s = math.cos(math.radians(tip)), math.sin(math.radians(tip))
            py, pz = py * c - pz * s, py * s + pz * c
        k0 = np.sqrt((px / size[0]) ** 2 + (py / size[1]) ** 2 + (pz / size[2]) ** 2)
        k1 = np.sqrt((px / size[0] ** 2) ** 2 + (py / size[1] ** 2) ** 2 + (pz / size[2] ** 2) ** 2)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)

    # --- what is done with them

    def add(self, shape, melt=0.01):
        """Melts a shape into the block."""
        h = np.clip(0.5 + 0.5 * (self.field - shape) / melt, 0, 1)
        self.field = (self.field * (1 - h) + shape * h - melt * h * (1 - h)).astype(np.float32)

    def cut(self, shape, melt=0.004):
        h = np.clip(0.5 - 0.5 * (self.field + shape) / melt, 0, 1)
        self.field = (self.field * (1 - h) - shape * h + melt * h * (1 - h)).astype(np.float32)

    def swell(self, much):
        """Moves the surface out by `much`, a number or a field."""
        self.field = (self.field - much).astype(np.float32)

    def noise(self, scale, seed, stretch=(1, 1, 1)):
        """Soft lumps between -1 and 1, the same for the same seed."""
        rough = np.random.default_rng(seed)
        total = 0
        for _ in range(7):
            way = rough.normal(size=3)
            way *= scale * rough.uniform(0.6, 1.5) / np.linalg.norm(way)
            total = total + np.sin(self.x * way[0] * stretch[0] + self.y * way[1] * stretch[1] + self.z * way[2] * stretch[2] + rough.uniform(0, 6.28))
        return total / 3.2

    # --- and what comes out

    def mesh(self, name, most=None):
        """The surface as an object, lighter but with the normals of the fine one."""
        grid = openvdb.FloatGrid(1.0)
        grid.copyFromArray(self.field)
        points, quads = grid.convertToQuads(0.0)
        points = points * self.grain + self.low
        data = bpy.data.meshes.new(name)
        data.from_pydata(points.tolist(), [], quads[:, ::-1].tolist())
        data.update()
        thing = bpy.data.objects.new(name, data)
        bpy.context.scene.collection.objects.link(thing)
        # Outwards, whichever way the library turned them.
        probe = data.polygons[len(data.polygons) // 2]
        if Vector(self.slope(np.array([probe.center]))[0]).dot(probe.normal) < 0:
            data.flip_normals()
        triangles = sum(len(p.vertices) - 2 for p in data.polygons)
        if most and triangles > most:
            bpy.context.view_layer.objects.active = thing
            modifier = thing.modifiers.new("light", "DECIMATE")
            modifier.ratio = most / triangles
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        return thing

    def slope(self, points):
        """Which way is out, at these points."""
        where = (np.asarray(points, np.float32) - self.low) / self.grain
        found = np.zeros((len(where), 3), np.float32)
        for axis in range(3):
            step = np.zeros(3, np.float32)
            step[axis] = 0.75
            found[:, axis] = self._at(where + step) - self._at(where - step)
        size = np.linalg.norm(found, axis=1, keepdims=True)
        return found / np.maximum(size, 1e-9)

    def _at(self, where):
        top = np.array(self.field.shape) - 2
        base = np.clip(np.floor(where).astype(int), 0, top)
        part = np.clip(where - base, 0, 1)
        total = 0
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    weight = np.abs(1 - dx - part[:, 0]) * np.abs(1 - dy - part[:, 1]) * np.abs(1 - dz - part[:, 2])
                    total = total + weight * self.field[base[:, 0] + dx, base[:, 1] + dy, base[:, 2] + dz]
        return total


def ridge(wave, sharp=1.35):
    """Turns a wave into folds: round on top, pinched between."""
    return 1 - np.abs(wave) ** (1 / sharp) * 2


def near(distance, reach):
    """1 at a place, fading to nothing `reach` away."""
    return np.exp(-((distance / reach) ** 2))

"""Stones that fall: Blender's physics drops them once, and the game plays what it saw."""

import math
import random

import bpy
from mathutils import Matrix, Vector

from . import rig as rigs
from .kit import Model, bake_shade, chunk, linear, mix, smoothstep

HALF = 1.1


def _solid(name, size, at, turn=(0, 0, 0)):
    """Something the stones bounce on, which is not exported."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=at, rotation=turn)
    block = bpy.context.active_object
    block.name, block.scale = name, size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.rigidbody.object_add(type="PASSIVE")
    block.rigid_body.collision_shape = "BOX"
    block.rigid_body.friction, block.rigid_body.restitution = 0.9, 0.1
    return block


def _drop(name, clip, stones, frames, setting):
    """`stones` are (part, colour, start, turn, speed). Returns the rig and the model."""
    scene = bpy.context.scene
    bpy.ops.rigidbody.world_add()
    world = scene.rigidbody_world
    world.substeps_per_frame, world.solver_iterations = 20, 20
    world.point_cache.frame_start, world.point_cache.frame_end = 1, frames
    blocks = setting()
    actors = []
    for index, (part, _, start, turn, speed) in enumerate(stones):
        mesh = bpy.data.meshes.new(f"{name}{index}")
        mesh.from_pydata([tuple(p) for p in part.points], [], part.faces)
        actor = bpy.data.objects.new(f"{name}{index}", mesh)
        scene.collection.objects.link(actor)
        actor.location, actor.rotation_euler = start, turn
        bpy.context.view_layer.objects.active = actor
        for other in bpy.context.selected_objects:
            other.select_set(False)
        actor.select_set(True)
        bpy.ops.rigidbody.object_add(type="ACTIVE")
        body = actor.rigid_body
        body.collision_shape, body.mass = "CONVEX_HULL", 1 + part_size(part) * 20
        body.friction, body.restitution = 0.85, 0.12
        body.linear_damping, body.angular_damping = 0.05, 0.25
        if speed:
            # A push: it is carried for two frames, then let go with the speed it has.
            body.kinematic = True
            body.keyframe_insert("kinematic", frame=1)
            actor.keyframe_insert("location", frame=1)
            actor.location = Vector(start) + Vector(speed) * (2 / scene.render.fps)
            actor.keyframe_insert("location", frame=3)
            body.kinematic = False
            body.keyframe_insert("kinematic", frame=3)
        actors.append(actor)

    seen = []
    for frame in range(1, frames + 1):
        scene.frame_set(frame)
        graph = bpy.context.evaluated_depsgraph_get()
        seen.append([actor.evaluated_get(graph).matrix_world.copy() for actor in actors])
    bpy.ops.rigidbody.world_remove()
    for leftover in (*actors, *blocks):
        bpy.data.objects.remove(leftover)

    # The model is built as the stones came to rest, which is the pose the shade is baked in.
    last = seen[-1]
    bones = {"root": (None, (0, 0, 0), (0, 0, 0.1))}
    model = Model(name)
    for index, (part, color, *_) in enumerate(stones):
        at = last[index].translation
        bones[f"stone{index}"] = ("root", at, at + Vector((0, 0, 0.1)))
        lying = part.bent(lambda p, m=last[index]: m @ p)
        model.add(lying, color, f"stone{index}", sharp=18)
    rig = rigs.build(f"{name}Rig", bones)
    body = model.join()
    bake_shade(body, strength=0.6)
    rigs.bind(body, rig)

    rig.animation_data_create()
    action = bpy.data.actions.new(clip)
    rig.animation_data.action = action
    for frame, matrices in enumerate(seen, 1):
        for index, matrix in enumerate(matrices):
            bone = rig.pose.bones[f"stone{index}"]
            rest = bone.bone.matrix_local
            bone.rotation_mode = "QUATERNION"
            bone.matrix_basis = rest.inverted() @ matrix @ last[index].inverted() @ rest
            bone.keyframe_insert("location", frame=frame)
            bone.keyframe_insert("rotation_quaternion", frame=frame)
    rig.animation_data.action = None
    track = rig.animation_data.nla_tracks.new()
    track.name = clip
    track.strips.new(clip, 1, action).name = clip
    track.mute = True
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix()
    return rig, body


def part_size(part):
    return max(p.length for p in part.points) ** 3


def _painted(low, high, light):
    low, high = linear(low), linear(high)
    return lambda p: tuple(c * light for c in mix(low, high, smoothstep(0, 0.45, p.z)))


def rubble():
    """The roof of a fault comes down in the middle of the room."""
    rough = random.Random(4)
    stones = []
    for index in range(20):
        size = (0.3, 0.26, 0.23, 0.2, 0.18)[index] if index < 5 else rough.uniform(0.07, 0.16)
        part = chunk(rough, (size, size * rough.uniform(0.75, 1), size * rough.uniform(0.6, 0.85)), 14 if index < 5 else 10)
        angle, out = index * 2.4, rough.uniform(0.02, 0.42)
        start = (math.cos(angle) * out, math.sin(angle) * out, 2.3 + index * 0.17)
        turn = tuple(rough.uniform(0, 6) for _ in range(3))
        stones.append((part, _painted("#454b5c", "#98a0b4", rough.uniform(0.85, 1.15)), start, turn, None))

    def setting():
        floor = _solid("floor", (6, 6, 1), (0, 0, -0.52))
        # A funnel keeps the heap in the room, clear of the walls.
        sides = [
            _solid(f"side{i}", (0.2, 3, 4), (math.cos(a) * 1.0, math.sin(a) * 1.0, 2), (0, 0, a))
            for i, a in enumerate(k * math.pi / 2 for k in range(4))
        ]
        return [floor, *sides]

    return _drop("rubble", "Fall", stones, 54, setting)


def breach():
    """What a charge throws into the room from its eastern wall."""
    rough = random.Random(8)
    stones = []
    for index in range(16):
        size = rough.uniform(0.045, 0.085)
        part = chunk(rough, (size, size * 0.8, size * 0.65), 10)
        start = (0.98, rough.uniform(-0.3, 0.3), 0.12 + index * 0.032)
        aside = rough.choice((-1, 1)) * rough.uniform(0.7, 1.7)
        speed = (-rough.uniform(0.8, 2.6), aside, rough.uniform(1.2, 3.4))
        stones.append((part, _painted("#3b4f60", "#87a3b5", rough.uniform(0.85, 1.15)), start, (index, index * 2, 0), speed))

    def setting():
        floor = _solid("floor", (6, 6, 1), (0, 0, -0.52))
        return [floor, _solid("east", (0.2, 4, 4), (1.3, 0, 2)), _solid("north", (4, 0.2, 4), (0, 0.98, 2)), _solid("south", (4, 0.2, 4), (0, -0.98, 2)), _solid("west", (0.2, 4, 4), (-0.98, 0, 2))]

    return _drop("breach", "Burst", stones, 48, setting)

"""A skeleton, and animations written as poses: angles in degrees around the axes of the world.

x leans forward or back, y tips to a side, z turns. Each bone adds to what carries it.
"""

import math

import bpy
from mathutils import Euler, Matrix, Vector


def build(name, bones):
    """`bones` gives for each name its parent, its head and its tail."""
    data = bpy.data.armatures.new(name)
    data.pose_position = "POSE"
    rig = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (parent, head, tail) in bones.items():
        edit = data.edit_bones.new(bone)
        edit.head, edit.tail = head, tail
        if parent:
            edit.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for bone in rig.pose.bones:
        bone.rotation_mode = "QUATERNION"
    return rig


def bind(model, rig):
    model.parent = rig
    modifier = model.modifiers.new("rig", "ARMATURE")
    modifier.object = rig


def _place(rig, pose):
    """Puts the rig in a pose. `at` moves a bone, `size` swells it, in the axes of the world.

    `about` turns it around axes of one's own, for limbs that are on none of the world's.
    """
    for bone in rig.pose.bones:
        rest = bone.bone.matrix_local.to_3x3()
        move = pose.get(bone.name, {})
        if isinstance(move, tuple):
            move = {"turn": move}
        turn = Euler([math.radians(a) for a in move.get("turn", (0, 0, 0))]).to_matrix()
        for axis, angle in move.get("about", ()):
            turn = Matrix.Rotation(math.radians(angle), 3, axis) @ turn
        bone.rotation_quaternion = (rest.inverted() @ turn @ rest).to_quaternion()
        bone.location = rest.inverted() @ Vector(move.get("at", (0, 0, 0)))
        size = move.get("size", 1)
        bone.scale = (size,) * 3 if isinstance(size, (int, float)) else size


def _aim(rig, bone, way):
    """Points a bone somewhere without moving its root, nor twisting it."""
    rest = bone.bone.matrix_local.to_3x3()
    straight = (bone.bone.tail_local - bone.bone.head_local).normalized()
    turn = straight.rotation_difference(way.normalized()).to_matrix()
    bone.matrix = Matrix.Translation(bone.head) @ (turn @ rest).to_4x4()
    bpy.context.view_layer.update()


def _turned(rig, bone, place, angles):
    """Puts a bone somewhere, turned as told from the way it was built."""
    turn = Euler([math.radians(a) for a in angles]).to_matrix()
    bone.matrix = Matrix.Translation(place) @ (turn @ bone.bone.matrix_local.to_3x3()).to_4x4()
    bpy.context.view_layer.update()


def _reach(rig, pose):
    """What a pose asks for by place: `plant` puts feet somewhere, `grasp` hands, `held` a tool.

    Places are those of the rig. Knees go forward, elbows down and out, as they do. A foot comes
    with how much it tips and turns; a tool without a place stays in the hand.
    """
    bpy.context.view_layer.update()
    for side, (place, tip, out) in pose.get("plant", {}).items():
        leg, shin, foot = (rig.pose.bones[part + side] for part in ("leg", "shin", "foot"))
        upper, lower = leg.bone.length, shin.bone.length
        hip = leg.head.copy()
        way = Vector(place) - hip
        far = min(way.length, (upper + lower) * 0.998)
        way.normalize()
        spread = math.radians(out)
        ahead = Vector((math.sin(spread), -math.cos(spread), 0.15))
        ahead = (ahead - way * ahead.dot(way)).normalized()
        along = (upper**2 - lower**2 + far**2) / (2 * far)
        knee = hip + way * along + ahead * math.sqrt(max(0.0, upper**2 - along**2))
        _aim(rig, leg, knee - hip)
        _aim(rig, shin, hip + way * far - knee)
        _turned(rig, foot, hip + way * far, (tip, 0, out))
    for side, place in pose.get("grasp", {}).items():
        arm, fore, hand = (rig.pose.bones[part + side] for part in ("arm", "fore", "hand"))
        upper, lower = arm.bone.length, fore.bone.length + hand.bone.length
        shoulder = arm.head.copy()
        way = Vector(place) - shoulder
        far = min(way.length, (upper + lower) * 0.995)
        way.normalize()
        out = Vector((0.55 if side == ".L" else -0.55, 0.25, -0.8))
        out = (out - way * out.dot(way)).normalized()
        along = (upper**2 - lower**2 + far**2) / (2 * far)
        elbow = shoulder + way * along + out * math.sqrt(max(0.0, upper**2 - along**2))
        _aim(rig, arm, elbow - shoulder)
        _aim(rig, fore, shoulder + way * far - elbow)
        _aim(rig, hand, shoulder + way * far - elbow)
    for name, (place, angles) in pose.get("held", {}).items():
        bone = rig.pose.bones[name]
        size = bone.scale.copy()
        _turned(rig, bone, place or bone.head.copy(), angles)
        bone.scale = size


def animate(rig, name, frames, loops=False):
    """One clip from poses by frame. A loop ends on the pose it starts with."""
    rig.animation_data_create()
    action = bpy.data.actions.new(name)
    rig.animation_data.action = action
    keys = sorted(frames)
    before = {}
    for frame in keys:
        _place(rig, frames[frame])
        _reach(rig, frames[frame])
        for bone in rig.pose.bones:
            # The short way round between two keys.
            last = before.get(bone.name)
            if last and last.dot(bone.rotation_quaternion) < 0:
                bone.rotation_quaternion.negate()
            before[bone.name] = bone.rotation_quaternion.copy()
            bone.keyframe_insert("rotation_quaternion", frame=frame)
            bone.keyframe_insert("location", frame=frame)
            bone.keyframe_insert("scale", frame=frame)
    if loops:
        for curve in curves(action):
            curve.modifiers.new("CYCLES")
            curve.update()
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, int(keys[0]), action)
    strip.name = name
    track.mute = True
    rig.animation_data.action = None
    return action


def curves(action):
    for layer in action.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                yield from bag.fcurves


def show(rig, name, frame):
    """Puts the rig as it is at a frame of a clip, to look at it."""
    for track in rig.animation_data.nla_tracks:
        track.mute = track.name != name
    bpy.context.scene.frame_set(int(frame))


def rest(rig):
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix()


def over(base, **changes):
    """A pose made from another: what it does not name stays as it was."""
    return {**base, **{name.replace("__", "."): move for name, move in changes.items()}}


def cycle(length, steps, pose):
    """`pose` takes how far the loop is, from 0 to 1. The last frame is the first one again."""
    return {1 + round(length * step / steps): pose(step / steps) for step in range(steps + 1)}

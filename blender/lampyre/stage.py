"""A photo studio: pictures of the models, to judge them before they go into the game."""

import math

import bpy
from mathutils import Vector

from .kit import linear


def light(strength=1.0):
    scene = bpy.context.scene
    world = scene.world or bpy.data.worlds.new("World")
    scene.world = world
    world.use_nodes = True
    back = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    back.inputs[0].default_value = (*linear("#2a3a44"), 1)
    back.inputs[1].default_value = 0.9
    for at, power, color, size in (((2, -3, 4), 170, "#ffe2b0", 1.5), ((-3, -1, 2.5), 70, "#8fc3e0", 2), ((0, 3.5, 3), 120, "#a9c8dc", 1)):
        lamp = bpy.data.objects.new("lamp", bpy.data.lights.new("lamp", "AREA"))
        lamp.data.energy, lamp.data.color, lamp.data.size = power * strength, linear(color), size
        lamp.location = at
        lamp.rotation_euler = (Vector((0, 0, 0.4)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(lamp)


def ground(color="#3b444b", size=30):
    bpy.ops.mesh.primitive_plane_add(size=size)
    plane = bpy.context.active_object
    plane.name = "ground"
    material = bpy.data.materials.new("ground")
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (*linear(color), 1)
    shader.inputs["Roughness"].default_value = 0.95
    plane.data.materials.append(material)
    return plane


def shoot(path, at, look, width=1400, height=700, lens=50, samples=48):
    scene = bpy.context.scene
    camera = scene.camera
    if not camera:
        camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
        scene.collection.objects.link(camera)
        scene.camera = camera
    camera.data.lens = lens
    camera.location = at
    camera.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.render.engine = "CYCLES"
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.view_settings.view_transform = "AgX"
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def use_graphics_card():
    preferences = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA"):
        try:
            preferences.compute_device_type = kind
        except TypeError:
            continue
        preferences.get_devices()
        for device in preferences.devices:
            device.use = device.type == kind
        bpy.context.scene.cycles.device = "GPU"
        return kind
    return "CPU"

"""Builds the models of the game. Called by build.sh."""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from lampyre import kit, paint  # noqa: E402

RAW = os.environ["LAMPYRE_RAW"]


def explorers():
    from lampyre import explorers as group
    from lampyre import moves

    rig, models = group.build(pictures=RAW)
    moves.animate_all(rig)
    return [rig, *models], True


def prowler():
    from lampyre import prowler as creature

    rig, model = creature.build(RAW)
    creature.animate_all(rig)
    return [rig, model], True


def rooms():
    from lampyre import rooms as cave

    return cave.build(pictures=RAW), False


def descent():
    from lampyre import descent as opening

    return opening.build(), False


def _falling(name):
    def build():
        from lampyre import falls

        return list(getattr(falls, name)()), True

    return build


def pictures():
    """The pictures of the menus. The team is built once, and each picture starts from it."""
    from lampyre import explorers as group
    from lampyre import moves, pictures

    folder, kept = os.path.join(RAW, "pictures"), os.path.join(RAW, "skins", "team.blend")
    os.makedirs(folder)
    rig, _ = group.build(pictures=os.path.dirname(kept))
    moves.animate_all(rig)
    bpy.ops.wm.save_as_mainfile(filepath=kept)
    for draw in (pictures.cave, pictures.portraits):
        bpy.ops.wm.open_mainfile(filepath=kept)
        models = [thing for thing in bpy.data.objects if thing.type == "MESH"]
        draw(folder, next(thing for thing in bpy.data.objects if thing.type == "ARMATURE"), models)
    kit.reset()
    pictures.rim(folder)
    return [], False


BUILDS = {
    "explorers": explorers,
    "prowler": prowler,
    "rooms": rooms,
    "descent": descent,
    "rubble": _falling("rubble"),
    "breach": _falling("breach"),
    "pictures": pictures,
}


def main():
    asked = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    names = [name for name in asked if name in BUILDS] or list(BUILDS)
    for name in names:
        kit.reset()
        objects, animated = BUILDS[name]()
        if "--keep" in asked:
            # To open in Blender and look around. The scripts stay the source.
            os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
            bpy.ops.file.pack_all()
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "out", name + ".blend"))
        for model in objects:
            if model.type == "MESH":
                print(f"model {name}/{model.name}: {kit.triangles(model)} triangles")
                paint.undress(model)
        if objects:
            kit.export(os.path.join(RAW, name + ".glb"), objects, animated)


main()

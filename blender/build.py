"""Builds the models of the game. Called by build.sh."""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from lampyre import kit  # noqa: E402

RAW = os.environ["LAMPYRE_RAW"]


def explorers():
    from lampyre import explorers as group
    from lampyre import moves

    rig, models = group.build()
    moves.animate_all(rig)
    return [rig, *models], True


def prowler():
    from lampyre import prowler as creature

    rig, model = creature.build()
    creature.animate_all(rig)
    return [rig, model], True


BUILDS = {"explorers": explorers, "prowler": prowler}


def main():
    asked = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    names = [name for name in asked if name in BUILDS] or list(BUILDS)
    for name in names:
        kit.reset()
        objects, animated = BUILDS[name]()
        kit.export(os.path.join(RAW, name + ".glb"), objects, animated)
        for model in objects:
            if model.type == "MESH":
                print(f"model {name}/{model.name}: {kit.triangles(model)} triangles")
        if "--keep" in asked:
            # To open in Blender and look around. The scripts stay the source.
            os.makedirs(os.path.join(HERE, "out"), exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "out", name + ".blend"))


main()

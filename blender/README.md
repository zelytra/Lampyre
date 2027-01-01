# The models

The characters of the game are modelled, rigged and animated by these Python scripts, which
[Blender](https://www.blender.org) runs. The scripts are the source: a shape is changed here and built
again, never in the `.glb` file.

```bash
bash blender/build.sh
```

It takes Blender 5.3 or later and Node, and writes to `webapp/src/scene/models`, which is committed: the
CI and the web app's image need neither. A name builds one file only, and `--keep` also saves the scene
as a `.blend` in `blender/out`, to look around in Blender:

```bash
bash blender/build.sh explorers --keep
```

| File | What it holds |
|---|---|
| `lampyre/kit.py` | The shapes everything is made of, their surfaces, the baked shade, the export. |
| `lampyre/rig.py` | Skeletons, poses and animations. |
| `lampyre/explorers.py`, `lampyre/moves.py` | The six explorers, one skeleton for all, and what they do. |
| `lampyre/prowler.py` | The prowler and its moves. |
| `lampyre/stage.py` | Lights and camera, to photograph a model while working on it. |

## What the game expects

- **Names.** A figure of `explorers.glb` bears the name of its role, and an animation the name that
  `webapp/src/scene/gestures.ts` gives it. `models.test.ts` checks that none is missing.
- **Size.** A model looks towards -y in Blender, which is the front of the board, with its feet at
  zero. An explorer is one unit tall without the hat; the scene scales them.
- **Colours are in the vertices**, with the shade baked in. No texture, no compressed mesh: the site's
  security policy refuses what it takes to read them.
- **Weight.** At most 7,000 triangles a character, and few surfaces, each of which costs a draw call.
  `webapp/scripts/check-bundle-size.mjs` holds the budget of the files.

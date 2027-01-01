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
| `lampyre/sculpt.py` | Shapes that melt into each other like clay: bodies, heads, hands, boots. |
| `lampyre/paint.py` | The picture that a model wears: its colours texel by texel, mud and seams included. |
| `lampyre/rig.py` | Skeletons, poses and animations. |
| `lampyre/body.py`, `lampyre/outfit.py` | The body of a caver in their suit, and what all cavers wear: harness, ropes, helmet. |
| `lampyre/explorers.py`, `lampyre/moves.py` | The six explorers and the gear of each, one skeleton for all, and what they do. |
| `lampyre/prowler.py` | The prowler and its moves. |
| `lampyre/stage.py` | Lights and camera, to photograph a model while working on it. |

## What the game expects

- **Names.** A figure of `explorers.glb` bears the name of its role, and an animation the name that
  `webapp/src/scene/gestures.ts` gives it. `models.test.ts` checks that none is missing.
- **Size.** A model looks towards -y in Blender, which is the front of the board, with its feet at
  zero. An explorer is one unit tall without the helmet; the scene scales them.
- **Colours** are in the vertices, or in a picture beside the model: each explorer has
  `explorers-<role>.webp`, which `webapp/src/scene/skins.ts` lists. Never a picture inside the `.glb`,
  nor a compressed mesh: the site's security policy refuses what it takes to read them.
- **Weight.** At most 15,000 triangles a character, and few surfaces, each of which costs a draw call.
  `webapp/scripts/check-bundle-size.mjs` holds the budget of the files.

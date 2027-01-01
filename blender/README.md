# The models

The characters and the cave of the game are modelled and animated by these Python scripts, which
[Blender](https://www.blender.org) runs. The scripts are the source: a shape is changed here and built
again, never in the `.glb` file.

```bash
bash blender/build.sh
```

It takes Blender 5.3 or later and Node, and writes to `webapp/src/scene/models`, and to
`webapp/src/pictures` for the menus. What it writes is committed: the CI and the web app's image need
neither. A name builds one file only, and `--keep` also saves the scene as a `.blend` in `blender/out`,
to look around in Blender:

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
| `lampyre/explorers.py`, `lampyre/moves.py` | The eight explorers and the gear of each, one skeleton for all, and what they do. |
| `lampyre/prowler.py` | The prowler and its moves. |
| `lampyre/stone.py` | Broken rock, its colours, the light it catches, and the picture of its grain. |
| `lampyre/flora.py` | What glows: mushrooms, brackets, crystals. |
| `lampyre/rooms.py` | The pieces a room is put together from, the ropes, and the water of the slide. |
| `lampyre/descent.py` | For the opening: the lift before it fell, its cable, and a stretch of shaft that repeats. |
| `lampyre/falls.py` | The rockfall and the blasted wall, simulated then recorded as animations. |
| `lampyre/pictures.py` | The pictures of the menus, photographed from the models. `POSES` says which move each class is caught in on its card. |
| `lampyre/stage.py` | Lights and camera, to photograph a model while working on it. |

## What the game expects

- **Names.** A figure of `explorers.glb` bears the name of its role, and an animation the name that
  `webapp/src/scene/gestures.ts` gives it. `models.test.ts` checks that none is missing.
- **Size.** A model looks towards -y in Blender, which is the front of the board, with its feet at
  zero. An explorer is one unit tall without the helmet; the scene scales them.
- **The cave.** Pieces are made for the east, corners for the south-east, and the game turns them. A way
  out stays free of rock and growth: `rock.test.ts` checks it for every kind of room.
- **The ground.** It is level, but in a ledge, a slide and a squeeze, which is a crevice: their heights,
  and the bends of the crevice, are written at the top of `rooms.py` and in
  `webapp/src/scene/layout.ts`, for the figures to walk on. `rock.test.ts` checks that the two agree.
- **Restraint.** The cave is dark and blue, the rims are bare rock, and a light is rare: explorers and
  ways out are seen first. Only the spore grotto is lush.
- **Colours** are in the vertices, or in a picture beside the model: each explorer has
  `explorers-<role>.webp`, which `webapp/src/scene/skins.ts` lists. For the cave, the vertex's alpha is
  its mould and its second coordinate its own light. Never a picture inside the `.glb`,
  nor a compressed mesh: the site's security policy refuses what it takes to read them.
- **Weight.** At most 15,000 triangles a character, and few surfaces, each of which costs a draw call.
  `webapp/scripts/check-bundle-size.mjs` holds the budget of the files.

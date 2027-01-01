# Supplied pictures

A picture placed in `pack/` under the right name replaces the drawing of the game. Without it, the
game shows its own drawing, so nothing here is required.

| File                    | Shown                                     | Useful size    |
| ----------------------- | ----------------------------------------- | -------------- |
| `pack/echo/<echo>.webp` | on the card of the echo                   | square, 264 px |
| `pack/role/<role>.webp` | as the badge of the role, cut to a circle | square, 120 px |

The names are those of [Echo](../protocol/Echo.ts) and [Role](../protocol/Role.ts). `.png` and `.jpg`
work too. Restart the development server after adding a file.

`pack/` is ignored by git: these pictures belong to others, and may only be published with their
written agreement. The images built by CI, and so the staging environment, do not have them. An image
built from a working copy that holds them does: do not push it.

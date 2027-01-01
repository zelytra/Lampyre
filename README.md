# Lampyre

**A cooperative cave exploration game for 1 to 6 players, in 3D, in the browser.** The lift
cable has snapped, the lamps are about to die, and the pit answers every round. Explore it room by
room, find the other way out among the last of its 65 rooms, and get everyone there before dark.

![The 3D board: a dark blue cave with rocky rims, the lift, six explorers, a prowler by its den and a mushroom grotto](docs/assets/board.jpg)

- **Play together from a link.** Create an expedition, send the invitation, and everyone joins from
  their own screen. No account, nothing to install.
- **A game that explains itself.** Each turn shows what you may do, what it costs, which face
  of the die it needs and, when something is not allowed, why. A hint is there for whoever wants one.
- **A living board.** The crew, the prowlers and the cave are modelled and animated in Blender. They run,
  swim, whistle, dig, fall and cheer as the game goes, among glowing moulds, water and rockfalls.
- **French and English**, on a phone as on a desktop.

The rules are in [docs/RULES.md](docs/RULES.md), in French like the game's first language.

> The name, the texts, the characters and the visuals of Lampyre were made for this repository. Its
> mechanics follow the rules its owner chose for it.

## Run it

With Docker, the whole game on <http://localhost:8088>:

```bash
docker compose -f deployment/docker-compose.yml up --build
```

To work on it, with a stable [Rust](https://rustup.rs) toolchain and Node 24, in two terminals:

```bash
cd backend && cargo run -p lampyre-server
```

```bash
cd webapp && npm ci && npm run dev
```

Then open <http://localhost:5173>. To play several seats on one machine, open the invitation in
another browser or in a private window: a seat belongs to the browser that took it.

## How it is made

| Part | What it is |
|---|---|
| [`backend/crates/engine`](backend/crates/engine) | The rules, in plain Rust: no network, no clock, no global randomness. |
| [`backend/crates/server`](backend/crates/server) | The sessions, over HTTP and WebSocket, with axum. It decides everything. |
| [`webapp`](webapp) | React and three.js. It shows what the server says, and animates it. |
| [`blender`](blender) | The scripts that model and animate the characters and the cave. |
| [`deployment`](deployment) | The compose stack and the Helm chart. |

[.claude/docs/ARCHITECTURE.md](.claude/docs/ARCHITECTURE.md) explains how they fit together, and
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) how the staging environment is set up.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), and [SECURITY.md](SECURITY.md) for anything that should not
be public.

# Lampyre

<p align="center">
  <a href="https://not.subterra.zelytra.fr"><img src="docs/assets/banner.jpg" alt="Lampyre. A pit that devours light, and you at the end of the rope. Eight cavers stand in front of an underground lake, among glowing mushrooms."></a>
</p>

<p align="center">
  <b>A cooperative cave exploration board game for 1 to 6 players, in 3D, in the browser.</b><br>
  <a href="https://not.subterra.zelytra.fr">Play the staging version</a> ·
  <a href="docs/RULES.md">Rules (French)</a> ·
  <a href=".claude/docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/zelytra/not-subterra/actions/workflows/backend.yml"><img src="https://github.com/zelytra/not-subterra/actions/workflows/backend.yml/badge.svg?branch=master" alt="backend"></a>
  <a href="https://github.com/zelytra/not-subterra/actions/workflows/webapp.yml"><img src="https://github.com/zelytra/not-subterra/actions/workflows/webapp.yml/badge.svg?branch=master" alt="webapp"></a>
  <a href="https://github.com/zelytra/not-subterra/actions/workflows/cd.yml"><img src="https://github.com/zelytra/not-subterra/actions/workflows/cd.yml/badge.svg?branch=master" alt="deployment"></a>
</p>

The lift cable has snapped. Behind you, no way up; ahead, a pit nobody has mapped, and lamps that
will not last. Explore it room by room, find the other way out among the very last ones, and get
everybody there before dark.

![A caver leaves the lift, squeezes through a crevice, climbs a ledge on a rope and crosses a mushroom grotto while a prowler closes in](docs/assets/reel.webp)

## What it does

- **Play together from a link.** Start an expedition, send the invitation, and everyone joins from
  their own screen. No account, nothing to install. Alone, you lead the whole team; with two or
  three players, each leads two explorers.
- **A game that explains itself.** Every turn shows what you may do, what it costs, the face of the
  die it needs and, when something is not allowed, why. Advice is one press away.
- **A pit that plays back.** At the end of each round the prowlers hunt, then a danger card is drawn
  and stays on the table: tremors, floods, spores, cave-ins.
- **Everything moves.** The explorers run, swim, climb, dig, fall and get back up; the rooms flood and
  come down. Every model and every animation is built by the scripts of this repository.
- **On a phone as on a desktop**, in French and in English.

![A turn of the medic: the order of play on the left, the dark cave in the middle with the spores card and the pile of rooms, and on the right the advice and the actions with their cost and risk](docs/assets/turn.jpg)

## A round, in short

1. **Everyone acts.** Each explorer has two actions: reveal a room, walk in, run, swim, heal, clear
   rubble, set a rope, hide. A room is drawn first, then placed where you choose.
2. **The prowlers hunt**, each towards the closest explorer.
3. **A danger card falls.** When the pile runs out, so do the lamps, and every round may take somebody.

The game ends when nobody is left standing in the pit. Everybody out is a **gold** medal, one missing
**silver**, two **bronze**; beyond that, the pit wins.

The whole rules are in [docs/RULES.md](docs/RULES.md), in French, the first language of the game.
Every number in them lives in one file, [`rules.json`](backend/crates/engine/rules.json).

## The eight explorers

| | | | |
|:---:|:---:|:---:|:---:|
| <img src="webapp/src/pictures/diver.webp" width="180" alt=""><br>**Diver**<br>Goes under in one basin, comes up in another. | <img src="webapp/src/pictures/scout.webp" width="180" alt=""><br>**Scout**<br>Throws a room back; prowlers ignore them. | <img src="webapp/src/pictures/geologist.webp" width="180" alt=""><br>**Geologist**<br>Keeps a room in reserve, clears rubble fast. | <img src="webapp/src/pictures/engineer.webp" width="180" alt=""><br>**Engineer**<br>Blasts a way through the walls. |
| <img src="webapp/src/pictures/climber.webp" width="180" alt=""><br>**Climber**<br>Sets ropes without fail, slips through crevices. | <img src="webapp/src/pictures/medic.webp" width="180" alt=""><br>**Medic**<br>Heals in one action, and sprints. | <img src="webapp/src/pictures/bodyguard.webp" width="180" alt=""><br>**Bodyguard**<br>Shelters the room, drives prowlers off. | <img src="webapp/src/pictures/leader.webp" width="180" alt=""><br>**Leader**<br>Has a teammate act out of turn. |

![The camp where a team is made: a card for each explorer with their powers, the invitation link, the players and the difficulty](docs/assets/explorers.jpg)

<details>
<summary>On a phone</summary>

![Three phone screens: a turn, the card of the climber, and the gold medal of a won game](docs/assets/phone.jpg)

</details>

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

```mermaid
flowchart TB
    subgraph browser [Browser]
        ui["React<br>menus, turn, help"]
        scene["three.js<br>the board"]
    end
    subgraph server [Rust server, axum]
        sessions["Sessions<br>lobby, seats, sockets"]
        engine["Engine<br>the rules, pure"]
    end
    blender["Blender scripts"] -- "models, pictures" --> scene
    ui -- "an action" --> sessions
    sessions --> engine
    engine -- "events, then the view" --> sessions
    sessions -- "WebSocket" --> ui
    ui --> scene
```

- **The server decides, the browser shows.** What a player may do, its cost, its risk and the reason
  of a refusal all come from the engine. No rule is written a second time in TypeScript.
- **The engine is pure.** No network, no clock, no randomness but its seed: a game can be replayed
  exactly, and the tests play hundreds of them.
- **What is hidden stays hidden.** The order of the rooms and of the cards never leaves the server.
- **Animation cannot lie.** Events are played one at a time, then the server's view has the last word.

| Folder | What it is |
|---|---|
| [`backend/crates/engine`](backend/crates/engine) | The rules, in plain Rust. |
| [`backend/crates/server`](backend/crates/server) | The sessions, over HTTP and WebSocket. |
| [`webapp`](webapp) | React, three.js and the types generated from Rust. |
| [`blender`](blender) | The scripts that model and animate the explorers, the prowlers and the cave. |
| [`deployment`](deployment) | The compose stack and the Helm chart. |

[ARCHITECTURE](.claude/docs/ARCHITECTURE.md) goes further, and [DEPLOYMENT](docs/DEPLOYMENT.md) tells
how a merge into `master` reaches staging.

## Contributing

Ideas, bug reports, translations and code are welcome: [CONTRIBUTING.md](CONTRIBUTING.md) has the
checks to run, and [SECURITY.md](SECURITY.md) is for anything that should not be public.

> The name, the texts, the characters and the visuals of Lampyre were made for this repository. Its
> mechanics follow the rules its owner chose for it.

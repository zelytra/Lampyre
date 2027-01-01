# Architecture

One game server, one static web app, no database.

```text
browser ── POST /api/sessions, /players ──▶ server ──▶ engine
browser ◀─────── WebSocket /socket ───────▶ (axum)     (the rules)
```

## Engine: `backend/crates/engine`

A `Game` is built from the seats, a difficulty and a seed. `apply(player, action)` is the only way to
change it, and returns the events that happened. A `seat` is an explorer's place around the table, a
`player` whoever plays them: one player may lead several explorers. There is no network, no clock and no randomness
beyond the seed, so a game can be replayed exactly.

| File | What it answers |
|---|---|
| `game.rs` | What an explorer's action does, and whose turn comes next. |
| `pit.rs` | The end of a round: the prowlers, the danger card, the marker. |
| `options.rs` | What may be done now, at what cost, with what risk, and otherwise **why not**. |
| `advice.rs` | What a sensible player would do. The hint button and the balance bot both use it. |
| `view.rs` | What players may see. The order of the rooms and of the cards stays behind. |
| `tile.rs`, `grid.rs` | The rooms and the geometry of the board. |
| `rules.json`, `rules.rs` | Every number of the game: costs, damage, rooms, cards, difficulties. |

`rules.json` is compiled into the server, which refuses to start on a file that cannot be played. What
a role or a card *does* stays in the code; how much it does is in the file. The names and the
texts are in `webapp/src/i18n/locales`.

`apply` refuses whatever `options()` does not allow, so the two cannot drift apart. That is also what
makes the guidance trustworthy: the interface shows the engine's own reasons.

`cargo test` plays hundreds of games, at random and by the advice, and checks that none blocks a
player or seals the pit.

## Server: `backend/crates/server`

| File | What it holds |
|---|---|
| `store.rs` | The sessions by code, and the sweep of the idle ones. |
| `session.rs` | One session: its lobby, its game, who is connected. |
| `socket.rs` | One connection: the handshake, the pings, the limits on what it may send. |
| `protocol.rs` | Every message, in both directions. |

- **A seat** is a random 128-bit token, given once when joining. The browser sends it in the first
  message of each connection, never in the URL, which proxies write to their logs.
- **A connection that drops** comes back by itself. The server answers with a full `welcome`, so
  there is nothing to catch up on. The others can skip the turn of somebody who is absent.
- **A room in hand is shown to everybody** where its player holds it (`hold`, then `held`). It is
  checked like an action and changes nothing in the game: nobody has to have seen it.
- **Sessions live in memory**, with a copy on disk. A second replica would not know the sessions of
  the first: this is why the chart runs exactly one pod. `save.rs` writes them to the file named by
  `LAMPYRE_SAVE` every minute and on the way out, and the next process takes them back. Without that
  variable, as on a developer's machine, the games end with the process. The file holds the seat
  tokens and the order of the rooms: it is never served.
- **A new version reads the games of the previous one.** A change to the fields of `Game` that
  cannot read them costs the games in progress, each on its own, and nothing else.

## Web app: `webapp/src`

| Folder | What it holds |
|---|---|
| `protocol` | Generated from the Rust types. Never edited. |
| `net` | The HTTP calls, the seats kept by this browser, the connection. |
| `game` | The state on screen, and how events are played onto it. |
| `scene` | The 3D board: the table, the tiles, the pawns and the tokens. All of it is code, there is no model to load. |
| `art` | The pictures supplied by others, shown in place of a drawing when they are there. |
| `features` | The screens: home, lobby, play. |
| `shared`, `styles`, `i18n` | The common components, the design tokens, the texts. |

**An update is a list of events and the view that results.** The store plays the events one at a time
with `applyEvent`, each long enough for its animation, then takes the server's view. Animation can
therefore never leave the screen in a wrong state: `playback.test.ts` replays a recorded game and
checks that both ways lead to the same board, and any leftover difference is erased by the view.

**A game opens on the table being set.** The store raises `opening` when the first board comes with an
update, not with a seat: whoever reloads or comes back does not see it again, nor does anyone under
`prefers-reduced-motion`. The first round waits in the store until `endOpening`, called once the pawns
are on their tile, by the *Skip* button, by a browser without WebGL, or by a limit of 15 seconds.

**A tile is a print.** `survey.ts` draws it on a canvas from its kind, its openings and a seed drawn
from its place: the same function prints the tiles of the board, those of the panels, of the rules and
of the home page. What happens to a room is never printed again: a flood, a
cave-in or the gas is a token laid on the tile, see `Tokens` in `Rooms.tsx`, and a rope or a breach is a
small tile laid across the border of the two rooms it links, see `slips.ts`. The wall of a ledge and the
slope of a slide are drawn by that border, and the tile of a rope goes on with the same drawing.

**A piece is carried.** `useCarried` takes a pawn or a prowler in an arc from where it stands to where
the view says it is. All pawns have one shape, `shared/profile.ts`, turned in 3D by the board and drawn
flat by the menus: only the paint of `shared/roleColor.ts` tells them apart.

**Menus are made of the same box.** `styles/tokens.css` holds its colours, and `scene/palette.ts` those
of the board. A title brushed on a card composes `styles/banner.module.css`, and `CaveArt` is the
picture at the back of the cards.

**What is explained is played.** `shared/stage` is a small table on which a `Scene` lays a few rooms, and
says who moves, when: `actors.ts` has the gestures (a hop, a roll, a card drawn), and `stage.ts` turns them
into the frames of a browser animation. `shared/powers/scenes.ts` holds one scene for each power of each
explorer, `shared/guide/steps.ts` one for each page of the tutorial, whose lines light up when the picture
comes to them (`beats`): a line that is pressed takes the picture back there, through the `Reel` that
holds all its animations. A scene shows what the engine does and decides nothing: a rule that changes in
`rules.json` or in the engine is changed there too. Under `prefers-reduced-motion` it stands still on its
`still`.

**The tutorial brings its own texts.** They are in `i18n/locales/guide.*.json`, loaded with `Guide` by the
home page when it is asked for, and by the board.

**Help is one glance away.** `Inspector` finds the room under the mouse, or under a finger that stays on
it, and keeps `RoomNote` beside it: a press that asks plays nothing. `useGlance` and `GlanceSheet` do the
same for the card of a teammate and for the cheat sheet of the dangers, which a press keeps open.

The 3D part is loaded when a game is played, not with the home page.
`webapp/scripts/check-bundle-size.mjs` holds the budget of each.

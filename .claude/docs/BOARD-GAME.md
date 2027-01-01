# Developing the board game

How this game is made: its rules, its look, its animations and the way it is taught. It says in what
order to work, what each part has to hold, and what had to be done twice so that it is not done a
third time. The files themselves are described in [ARCHITECTURE](ARCHITECTURE.md).

The method is not tied to Lampyre: [the last section](#starting-another-board-game) takes it to
another game.

## The order of work

Each step leans on the one before it. A rule that moves after step 4 costs a scene, two texts and a
measurement.

| # | Step | It is done when |
|---|---|---|
| 1 | The rules, written for players | Every case has an answer, and the owner has read them. |
| 2 | The engine, without a screen | Hundreds of games reach an end, and each rule has its test. |
| 3 | A plain board that can be played | A whole game can be finished, alone and with others. |
| 4 | The look | The owner has chosen it on a few tiles, before the rest is drawn. |
| 5 | The animations | Every event can be followed without reading the journal. |
| 6 | The tutorial and the help | Somebody who has never played can play their first turn. |
| 7 | The opening, the end, the menus | They are made of the same box as the board. |

## The rules

**The owner's document is the source.** Read it whole before touching a rule, not only the paragraph
at hand: names, numbers, and what it does *not* have. [RULES](../../docs/RULES.md) then says in
French what the engine does.

- Nothing is added to it: no class, no resource, no exception that seemed to help.
- When a remark and the document disagree, the document holds until the owner changes it. Say so, and
  quote it.
- Where the document is silent, choose the simplest answer, write it in `RULES.md`, and say in the
  pull request that it is a choice.
- The names, the texts and the drawings are Lampyre's own.

**To change a rule**, in one pull request:

1. A failing test in `backend/crates/engine/src/tests.rs`, named after the rule
   (`there_are_never_more_than_three_prowlers`).
2. The engine, or only `rules.json` when it is a number.
3. `docs/RULES.md`, and the texts that quote the number in `webapp/src/i18n/locales`.
4. The scenes that show it: `shared/powers/scenes.ts` for a talent, `shared/guide/steps.ts` for the
   rest.
5. The recorded game and the generated types: see
   [CONTRIBUTING](../../CONTRIBUTING.md#two-files-that-are-generated).
6. For a number that changes the difficulty, `balance` before and after, in the pull request.

The engine is checked by playing. Its tests run games of four, five and six explorers to their end,
at random and by the advice. A new rule has to survive them: no player without a move, no pit closed
before the way out is found.

## Guiding the player

A board game on a table has somebody who knows the rules. Here the screen is that person.

- **What may be done comes from `options()`**: each action with its cost, its risk, the face of the
  die it needs, or the reason why not. An action that is refused stays visible, greyed out, with its
  reason.
- **The player decides in the order of the table.** To discover a room, they choose to reveal or to
  explore, *then* draw, *then* choose the exit and the way it is turned. Pressing a place never
  skips one of these.
- **When there is only one way, say so.** A dead end fits one way: the buttons that turn it give way
  to the reason.
- **No odds on the screen.** A danger is a card that is turned over at the end of the round, and
  stays in view for the whole of the next one.
- **What a player would see on the table is shown**: the rooms left in the pile, the cards left, the
  charges left, whose turn it is, where a teammate holds the room they have drawn.
- **What they would not see stays on the server**: the order of the rooms and of the cards.
- **A number is a sign**: crosses for the lives, stopwatches for the actions, a die with the lowest
  face that passes. A text writes `[action 2]`, `[life 1]` or `[die 4]`, and `Marked` draws it.

## The look

A board game laid on a table, at night: dark blue, a few glowing touches, little light.

| On the table | In the game |
|---|---|
| A room | A flat tile with its print, drawn by `survey.ts`. |
| An explorer | A small wooden person. All have one shape, and the colour of their role. |
| A flood, a cave-in, the gas | A token laid on the tile. The tile is never printed again. |
| A rope, a breach | A small tile across the border of the two rooms it links. |
| A danger, a role | A card. |
| An explorer on the ground, hidden, playing | The pawn lies down, goes under a cover, stands in a golden ring. |

- **A print tells the rule without a word.** A ledge is a sheer wall, since nobody gets past it
  without a rope. A slide is a slippery slope, since one goes down it and not back up. Rough ground
  has stalagmites, since one may be hurt there. Gas is green.
- **Two pieces that touch are drawn together.** The cliff is by the border where its rope will be
  laid, so that the rope goes on with the drawing.
- **Restraint.** One thing at a time bears the `--sun` colour: what to do next. When a screen feels
  like too much, take away before adding.
- **The menus are the same box.** They use `styles/tokens.css`, never a brighter theme of their own.

A change of look starts with a reference from the owner and a few tiles on a branch, in a
screenshot. The first look of this game, sculpted and realistic, was finished before it was compared
with this one, and then removed. A game loaded more than 4 MB with it, and loads about 410 kB now.

## The animations

An animation answers one question: **what has just happened?** The server sends events, and the
store plays them one at a time.

- **One event, one gesture of the table**: a pawn is carried in an arc, a tile is laid, a card is
  turned over, a die rolls, a token is put down.
- **`durationOf` sets the time of each.** 250 ms for what needs no look, 550 to 900 for a move or a
  blow, 1,250 for a roll, 2,600 for a danger card. What comes in a row is shorter: everybody rolls
  in a tremor.
- **The state never waits for the picture.** The server's view is taken after the events, and
  `playback.test.ts` checks on a recorded game that both agree. A new event needs its case in
  `applyEvent` and in `durationOf`, and its place in the list of that test.
- **Nobody is held.** The opening can be skipped, is not shown again on a reload, and gives way by
  itself. When updates pile up, the playback goes four times as fast.
- **`prefers-reduced-motion` is a way to play**, not a broken one: the opening is left out, and a
  scene stands still on the moment that tells it best.

## Teaching the game

Nobody reads a page of rules. The help was one, and is now played.

| Where | What it teaches | File |
|---|---|---|
| The tutorial, on the home page and in a game | The whole game, one rule a page | `shared/guide/steps.ts` |
| The cheat sheet, its last chapter | The signs, the pieces, the rooms, the dangers, the roles | `shared/guide/Reference.tsx` |
| A role card | Each power, played when it is pressed | `shared/powers/scenes.ts` |
| A room, a teammate, the danger deck | What it does, under the mouse or a finger that stays | `scene/Inspector.tsx`, `shared/useGlance.ts` |
| The advice, beside the actions | What a sensible player would do now, and why | `advice.rs` |

The tutorial opens by itself on the first game, after the opening, and is one button away at the top
right from then on.

**A page is one rule.** It has a title, a few short lines, and a scene that shows exactly what they
say, with the pieces of the board. To add one:

1. Write the lines in `guide.fr.json`, then in `guide.en.json`. If there are too many, it is two
   pages.
2. Add the step to `steps.ts`, with the gestures of `shared/stage/actors.ts`. `beats` gives the
   moment of each line, from 0.
3. Choose `still`, the moment that tells the scene without moving.
4. Run `steps.test.ts`. It checks that each line has its beat in both languages and 1.5 seconds at
   least, that the scene lasts 14 seconds at most with half a second of rest at the end, and that no
   piece is in two moves at once.
5. Watch it whole, in both languages. The tests cannot tell that a pawn walks through a wall, or
   that the scene shows another rule than its line.

**The reader holds the film.** A press on the picture stops it, a press on a line takes it back to
that line. An animation takes part in this only when it is played through `usePlayed`, which puts it
in the `Reel`: never a CSS animation of its own in a scene.

The scene of a power follows the same rules, in 6 seconds at most.

## Looking at it, and playing it

The tests do not see the screen, and do not know whether the game is fun.

| Size | What breaks there |
|---|---|
| 375 × 812 | Panels over the board, targets under 44 px, a page wider than the screen |
| 812 × 375 | Dialogs taller than the screen |
| 1400 × 840 | The reference |
| 2560 × 1080 and 3440 × 1440 | The home page: a blurred picture, empty sides |

- **Play a whole game to its end** after a change to the rules or to the play screen, and once with
  two browsers when it touches whose turn it is. One player may lead several explorers: try that
  too.
- **Measure the balance**, then give the figures. The bot only follows the
  advice of the game and is no team that talks: compare before and after, not with a target.
- **Say what was not seen.** A narrow window is not a phone.

## What had to be done twice

| What was done | What it became | What to keep from it |
|---|---|---|
| Rules written from an idea of the game: a danger after every turn, oil, lanterns | The rounds, the lives and the medals of the document | Read the document whole first. |
| Six classes, one of them invented, two missing | The eight of the document | Count what is in the document, then in the game. |
| A room laid where the player had pressed | Reveal or explore, draw, then place | Keep the order of the table. |
| Lights and mushrooms everywhere | A dark cave, few lights | Restraint. |
| Realistic models and animations | Tiles, tokens and wooden pawns | Compare looks on a few tiles. |
| Pawns that looked like chess pieces | Small people | A piece is known at a glance, from afar. |
| The cliff in the middle of the tile, its rope on the border | The cliff by the border | Draw together what touches. |
| One long page of help | Eighteen animated pages | Show, then tell. |
| A tutorial that could only be watched | Pause, and back to any line | Whoever learns sets the pace. |

## Starting another board game

1. Get the rules, and the right to use them. Without a written agreement, mechanics may inspire, but
   names, texts and drawings are made anew. Supplied pictures stay out of git until that agreement
   exists.
2. Write the rules for players, list what is not said, and have the gaps settled before the engine.
3. Write the engine as a pure Rust crate: a seed, `apply`, `options` with its reasons, events, a
   view without what is hidden. Put every number in one file.
4. Add `advice` early. It gives the advice on screen, the bot that measures the balance, and the
   games that test the rest.
5. Put the server and a plain board around it, and play a whole game with two browsers on staging.
6. Show two looks on three tiles, a pawn and a card. Draw the rest once one is chosen.
7. Animate event by event, then build the small stage once and use it for the powers and the
   tutorial.
8. Write the tutorial when the rules have stopped moving, and give it to somebody who has never
   played.

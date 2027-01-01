# Lampyre: project instructions

**Lampyre** is a cooperative cave exploration board game played in 3D in the browser. The repository,
the packages, the images and the chart carry its name; only the address of staging keeps the former
one. Its mechanics follow the document the owner supplied, and its names, texts and 3D shapes are its
own: never bring in those of a published game. The one exception is the pictures the owner supplies,
used as they are and kept out of git: see [art](webapp/src/art/README.md).

This file holds what the code does not say. Where a document contradicts the code, the code wins;
fix the document in the same change.

| Touching | Read |
|---|---|
| how the parts talk to each other | [ARCHITECTURE](.claude/docs/ARCHITECTURE.md) |
| a rule, a number, a role | [RULES](docs/RULES.md), in French; the numbers are in `backend/crates/engine/rules.json` |
| a rule, the look, an animation, the tutorial | [BOARD-GAME](.claude/docs/BOARD-GAME.md): how the game is developed, and what had to be done twice |
| the chart, a deploy, the staging environment | [DEPLOYMENT](docs/DEPLOYMENT.md) |

## Commands

```bash
cd backend && cargo run -p lampyre-server    # :8080
```

```bash
cd webapp && npm ci && npm run dev           # :5173, proxies /api
```

The whole gate of each side, before a pull request is marked ready:

```bash
cd backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

```bash
cd webapp && npm run prettier:check && npm run lint:check && npm run typecheck && npm run test && npm run build && node scripts/check-bundle-size.mjs
```

```bash
npx --yes markdownlint-cli2@0.23.2 && bash deployment/helm/check-chart.sh
```

## Rules that hold everywhere

- **Smallest change that solves the request**, with what the repository already has. A good idea
  outside the request becomes an issue.
- **Test first.** See the test fail for the right reason, then write the code. A test is never
  deleted, skipped or loosened to get green.
- **The server decides, the web app shows.** What a player may do, and why not, comes from
  `options()` in the engine. A rule written a second time in TypeScript is a bug.
- **The engine stays pure**: no network, no clock, no randomness beyond the seed it is given. Two
  games with the same seed and the same actions are the same game, and the tests rely on it.
- **Hidden information stays on the server.** The view sent to players never holds the order of the
  rooms or of the echoes. The seat token never goes into a URL.
- `webapp/src/protocol/` and `webapp/src/test/transcript.json` are generated: see
  [CONTRIBUTING](CONTRIBUTING.md#two-files-that-are-generated).
- **A change to a number of the rules is measured** with the `balance` example, before and after.
- **No secret** in the repository, the web bundle or a command's output.
- **A screen change is looked at in a real browser at phone width** before it is called done; what
  was not seen is said in the report. Touch targets are at least 44 px. Animations are cut
  short under `prefers-reduced-motion`.

## Language

Everything in the repository is in English, except `docs/RULES.md`. Exchanges with the owner, reports
included, are in French. The application ships in French and English: author the copy in `fr.json`,
add the same key to `en.json`, no text hard-coded in a screen.

## From a request to staging

1. One branch per change, cut from an up-to-date `master`, never a commit on `master`.
2. The pull request's title is a conventional commit of 72 characters at most, since it is squashed
   into one. It updates the documents it makes stale.
3. A merge into `master` deploys to staging, https://not.subterra.zelytra.fr. The games in progress
   there go on, unless the fields of `Game` have changed: see
   [ARCHITECTURE](.claude/docs/ARCHITECTURE.md#server-backendcratesserver).
4. The report says what was done, what was measured, what was not verified, what is left.

No tooling signature or trailer in commits, pull requests or issues.

# Contributing to Lampyre

Bug reports, ideas, translations and code are all welcome. The
[Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere in this project. A security problem does
not belong in an issue: follow [SECURITY.md](SECURITY.md).

## Reporting a bug or asking for a feature

Open an [issue](https://github.com/zelytra/not-subterra/issues/new/choose) and pick the template
that fits. One issue per problem.

## Contributing code

1. **Open or pick an issue first**, and say there that you are working on it.
2. **Branch** from an up-to-date `master`: `feature/<topic>`, `fix/<topic>`, `docs/<topic>`. Nothing
   is committed on `master` directly.
3. **Write the test first**: a failing test, the smallest change that makes it pass, then the
   clean-up. A bug is reproduced by a test before it is fixed.
4. **Run the gate** of each side you touched. It is what CI runs:

   ```bash
   cd backend && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
   ```

   ```bash
   cd webapp && npm run prettier:check && npm run lint:check && npm run typecheck && npm run test && npm run build && node scripts/check-bundle-size.mjs
   ```

5. **Open a pull request** against `master` and fill in the template. Its title is a
   [conventional commit](https://www.conventionalcommits.org/) in English, 72 characters at most
   (`feat(engine): …`, `fix(webapp): …`): pull requests are squash-merged, so the title becomes the
   commit. Put `Closes #<issue>` in the description.

## Two files that are generated

`cargo test` writes the TypeScript types of the protocol to `webapp/src/protocol/`. Commit them with
the change that altered them, and never edit them by hand.

`webapp/src/test/transcript.json` is a real game recorded by the engine, which the web app's tests
replay. After a change to the rules or to the protocol, record it again:

```bash
cd backend && cargo run -q -p lampyre-engine --example transcript > ../webapp/src/test/transcript.json
```

CI fails when either one is out of date.

## Changing the rules

`docs/RULES.md` and the engine change together, in the same pull request. A change to a number that
affects difficulty comes with a measurement before and after:

```bash
cd backend && cargo run --release -p lampyre-engine --example balance
```

It plays each difficulty and crew size with a bot that follows the in-game advice.

## Language

Code, comments, commits, pull requests and documentation are written in **English**. The exception
is `docs/RULES.md`, written for players in French. The application speaks French and English:
player-facing text goes through `webapp/src/i18n/locales/`, authored in `fr.json` with the same key
in `en.json`. A test fails when a key exists in only one of them, and the linter refuses text written
directly in a component.

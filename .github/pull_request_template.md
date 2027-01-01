<!-- markdownlint-disable MD041 -->
<!-- Title: a conventional commit in English, e.g. `feat(engine): …`, `fix(webapp): …`.
     Pull requests are squash-merged, so the title becomes the commit on `master`. -->

Closes #

## Why

<!-- The problem this solves, or the bug in one line with its evidence. -->

## What changed

<!-- The change and the reasoning behind it, not a list of files. For a bug: the new test's failing
     output before the fix ("Red first"). -->

## Verification

<!-- The commands that ran and their results. Never claim a check that did not run. -->

- [ ] A test was written first and locks the new behaviour
- [ ] Backend: `cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test`
- [ ] Webapp: `npm run prettier:check && npm run lint:check && npm run test && npm run build`
- [ ] A visible change was looked at in a real browser, at phone width too
- [ ] `docs/RULES.md` updated, if a rule changed

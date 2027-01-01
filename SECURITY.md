# Security policy

## Reporting a vulnerability

**Please do not report security problems in a public issue, discussion or pull request.**

Report them privately through GitHub:
[**Report a vulnerability**](https://github.com/zelytra/not-subterra/security/advisories/new). Only
the maintainer can read the report. Please include what is affected and the commit, the steps to
reproduce it, and what an attacker could do with it.

You will get an acknowledgement within **7 days**, and an assessment within **30 days**. Once a fix
is out, a public advisory credits you, unless you would rather stay anonymous.

## Scope

| In scope | Out of scope |
|---|---|
| The code in this repository: game server, web app, Helm chart, CI workflows | Denial of service, load or volume testing |
| The staging deployment at `not.subterra.zelytra.fr`, **non-destructive checks only** | Social engineering, or physical attacks |
| | Anything that disturbs other players' games: stop and report what you found |

## What the game keeps

There is no account and no database. A session holds the names its players typed and the state of
their game, in the server's memory, and disappears with it. A seat is protected by a random 128-bit
token that only the browser that took the seat receives.

## Supported versions

Only the latest `master` gets security fixes.

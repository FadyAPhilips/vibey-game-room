# 0024: Version numbers and the changelog

**Status:** Accepted, 2026-12-31

## Context

Players should be able to see what changed, and everyone needs a way to say which version they mean.

## Decision

- The site has one version number, x.y.z:
  - **x** for a major release that changes the site drastically
  - **y** for a release with new features, which is the usual kind
  - **z** for a release with only small fixes
- The numbers after the one that goes up start at 0 again.
- Every release to `main` gets the next number and an entry in the changelog, written for players.
- The list in `apps/web/src/changelog.ts` is the only place that holds the version. Its first entry is the current one.
- 1.0.0 is the first version that was online. Later releases were numbered afterwards.

## Consequences

- The changelog is part of the site, so it always matches the version someone is using.
- A test checks that no number is skipped or used twice.
- The `version` of a game is something else: it says which rules a saved match was played with, and players never see it.

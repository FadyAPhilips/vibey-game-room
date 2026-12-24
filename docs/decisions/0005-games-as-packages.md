# 0005: Games as separate packages

**Status:** Accepted, 2026-12-24

## Context

Games are developed individually. We usually have 2 to 10 players, and house rules arrive over time as game updates.

## Decision

- Each game is a package implementing a shared interface: setup, legal moves, applying a move, what each player can see, and scoring.
- Rules code has no network or UI code in it, so it can be tested alone.
- The engine supports 2 to 10 players. Each game declares its own minimum and maximum.
- More than one player may be allowed to act at once, for trades and simultaneous choices.
- House rules are written in code and released as game updates. A rule can be always on, or offered as a lobby option when groups may want to turn it off.
- Each match records its game version and options.

## Consequences

- Adding a game should not require changes to the launcher, lobby or accounts.
- A rules update must keep unfinished matches working, including paused ones. See [0006](0006-pausing-games.md).
- Catan-style rules are normally for 3 to 4 players, or 5 to 6 with an extension. Other counts need our own board size, piece counts and turn rules.

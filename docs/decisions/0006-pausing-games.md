# 0006: Pausing and resuming games

**Status:** Accepted, 2026-12-24. The open questions below are still to be decided.

## Context

Some games will not finish in one sitting. Players want to come back to them later.

## Decision

- The host can pause a game. It also pauses by itself when every player has left.
- A paused game keeps its full state, seats, options and log in the database. It needs no running server.
- Paused games appear in each player's launcher and in that game's menu.
- Seats stay reserved for the same accounts. Play resumes when all of them are back.
- Paused games do not expire.

## Consequences

- Everything needed to continue must be in the saved state, including shuffled decks and pending trades. Nothing important may live only in memory or in the browser.
- A paused game may outlive several rules updates. An update must still load older saved games, converting them if needed, and must include a test that does so.
- A house rule added in an update applies to new matches only. Paused matches keep the rules they started with.

## Open questions

- If someone cannot return, can the others replace that player, remove them, or only end the game?
- Should pausing need a vote instead of being the host's choice?

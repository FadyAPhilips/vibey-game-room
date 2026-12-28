# 0006: Pausing and resuming games

**Status:** Accepted, 2026-12-24. The open questions were settled the same day.

## Context

Some games will not finish in one sitting. Players want to come back to them later.

## Decision

- The host can pause a game. It also pauses by itself once every player has been gone for a minute.
- A paused game keeps its full state, seats, options and log in the database. It needs no running server.
- Paused games appear in each player's launcher and in that game's menu.
- Seats stay reserved for the same accounts. Once all of them are back, the host resumes play.
- Paused games are kept for 30 days after someone last opens them ([0018](0018-room-cleanup.md)). Any player can end one, for example when someone cannot return.
- Leaving the room or being removed still ends the match ([0008](0008-matches.md)), unless the game carries on ([0015](0015-leaving-a-match.md)).

## Consequences

- Everything needed to continue must be in the saved state, including shuffled decks and pending trades. Nothing important may live only in memory or in the browser.
- A paused game may outlive several rules updates. An update must still load older saved games, converting them if needed, and must include a test that does so.
- A house rule added in an update applies to new matches only. Paused matches keep the rules they started with.

## Settled questions

- **If someone cannot return, can the others replace that player?** Not for now. They can wait or end the game. Replacing a player can be added when a longer game needs it.
- **Should pausing need a vote?** No. The host decides alone.

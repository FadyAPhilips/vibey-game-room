# 0015: Leaving a match without ending it

**Status:** Accepted, 2026-12-27

## Context

[0008](0008-matches.md) ends the match for everyone when a player leaves or is removed. That is harsh in a game for up to 10 players.

## Decision

- A game can say that it carries on when someone leaves, and what happens to that player's turn and cards. Moja does this.
- Games that do not say so still end, as before.
- The others keep their seat numbers, so nothing saved about them has to change.
- The match ends when only one player is left, and that player wins.
- Someone who left cannot return to that match, as nobody can join while one is being played.

## Consequences

- A game carries on if it has a `leave` function, which the server uses for leaving and for being removed.
- Someone who left still has a seat number, so the server checks who is in the room before showing them the match or letting them act.
- Resuming a paused match waits only for the players still in it.
- Closing the tab still does not count as leaving.

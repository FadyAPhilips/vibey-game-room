# 0018: Cleaning up unused rooms

**Status:** Accepted, 2026-12-27. Replaces "paused games do not expire" in [0006](0006-pausing-games.md).

## Context

A room only closes when the host closes it or the last player leaves. Most people just close the tab, so rooms pile up.

## Decision

- A room is deleted once nobody has had it open for a day.
- If its match is unfinished, it is kept for 30 days instead. The launcher says so above the paused games.
- Opening the room starts its time again.
- Results stay in the players' match history. An unfinished match is saved there as ended early, which counts for nobody.

## Consequences

- The server checks every hour, and notes which rooms are open. The time a room was last used can be an hour off.
- The invite link of a deleted room stops working.
- Nobody is told before a paused game is deleted.

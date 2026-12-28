# 0010: How the turn timer works

**Status:** Accepted, 2026-12-25

## Decision

- The game says what is being timed and for how long. It also decides what happens when time runs out, so the rules stay in one place.
- One countdown can wait for another. In Sheep for Brick, a player's turn waits while others discard or the robber moves.
- A game can add time to a countdown while it runs, for example when a player does something.
- The server keeps the time. What is left is saved with the match after every move, pause and resume.
- Players are sent the time left, not the time it ends, so a wrong clock on someone's computer does not matter. Their browser counts down between updates.
- After a restart, the countdown goes back to what it was after the last move or resume. Nobody loses time because the server was away.

## Consequences

- A game without a timer needs no changes.
- The timers themselves are kept in the server's memory, and set again from the saved match. This works for one server. Running several would need another way to share them.
- A player who is away does not hold up the others: their turns end by themselves. If nobody does anything for several rounds, the match pauses ([0019](0019-cost-limits.md)). If everyone leaves, it pauses as described in [0006](0006-pausing-games.md).

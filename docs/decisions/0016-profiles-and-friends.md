# 0016: Profiles, friends and match history

**Status:** Accepted, 2026-12-27

## Context

Matches were deleted together with their room, so nothing was left to show afterwards. Display names aren't unique, so they can't be used to find someone.

## Decision

- When a match ends, its result is saved apart from the room: who played, who won, the scores and what the game counted. This happens in the same transaction, so a match can't end without it.
- A match that ends early shows in the history with who left, and counts for nobody. Closing the room during a match is leaving too.
- In a game that carries on without someone ([0015](0015-leaving-a-match.md)), the result counts for the others. Whoever left is shown as having left, which counts as neither a win nor a loss.
- Games choose their own stats with `stats` and `statsFor`. A stat is added up over every match, or shows the best one. Sheep for Brick counts them while playing, because its log drops older entries.
- Players add friends with a personal link, or directly if they are in the same room or have played together. The other player always has to accept. There is no search. A player can replace their link.
- Friends and people who have played together can see each other's matches and stats. Others in the same room see only a name and picture. Strangers get the same answer as for a player who doesn't exist.
- Friends can invite each other to a room they are in. An invitation lasts a day, and disappears with the room.
- Every page keeps one connection open. The server only says that something changed, and the page then loads its friends again.

## Consequences

- Matches from before this change are not in anyone's history.
- A match history shows the names of everyone who took part, also to viewers who don't know them all.
- Declining a request doesn't stop someone from asking again. Blocking can be added if that becomes a problem.
- Never change a stat's id, or its earlier numbers are lost.

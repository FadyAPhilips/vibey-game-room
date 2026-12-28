# 0020: Watching a match

**Status:** Accepted, 2026-12-28

## Context

Nobody can join a room during a match, so friends who arrive late can only wait. Watching must not show anyone's cards, because a spectator could be talking to a player.

## Decision

- Anyone signed in who has the link can watch, unless the host turns it off. It is on by default. Turning it off sends out whoever is watching.
- People the host removed can't watch.
- Public matches that can be watched are listed in the game's menu.
- Players see who is watching.
- Spectators have the seat `SPECTATOR` (-1), which no player has. The server gives them the game's `viewFor` that seat, so hidden information never leaves the server.
- A game has to say that it supports this, with `spectators: true`. Until then nobody can watch it.
- At most 10 people can watch a room, because each of them is sent every move ([0019](0019-cost-limits.md)).
- Watching doesn't count as being there. A match still pauses, and a room still closes, when all its players have gone.

## Consequences

- A new game needs a test that its view for spectators has nothing hidden in it. A shared test in the catalog compares that view with what players see, and names the parts that need a closer look.
- What someone watches is live, without a delay. A player who watches from a second account learns nothing that isn't on the table.
- Spectators can take a free seat once the match is over.

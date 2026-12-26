# 0011: How players make things for a game

**Status:** Accepted, 2026-12-26

## Context

Players want to draw their own maps for Sheep for Brick. Other games may want something similar later, such as custom decks.

## Decision

- A game can say that players can make something for it. It gives the thing a name, something to start from, a way to check data from the browser, and a list of what still stops it from being played. Its editor is a component, like its board.
- The server saves these as data it doesn't look into, after the game has checked them. The same pages list, edit and delete them for every game.
- Only the maker can see, change or delete what they made. Unfinished ones can be saved, but not used in a room.
- An option can allow one of these instead of its usual choices. The browser only sends which one. The server looks it up, checks that it belongs to the host and is finished, and copies it into the room.
- Rooms keep that copy, so later changes don't affect them. The host picks it again to use a newer version.

## Consequences

- A new host keeps the map the last host chose, even though it isn't theirs.
- Everyone who can see a room can see the whole map in it.
- If a game changes how its creations are stored, it must still read the old ones.

# 0022: Sharing maps and decks, and copying played maps

**Status:** Accepted, 2026-12-30

Changes one part of [0011](0011-player-creations.md): others can now see what someone made, if its maker shares it.

## Context

Players want to give each other their maps and decks, and to play again on a map they liked. Maps are creations and decks are presets, which are stored apart.

## Decision

- The owner can make a link to a creation or preset. Any signed-in player who has the link can see it, with the owner's name, and save a copy of their own. There is no public list.
- The link shows the latest version. Copies don't change with it.
- The owner can stop sharing. The link then stops working for good, and sharing again makes a new one. Deleting the original does the same.
- The code is stored apart from the creation, because rooms copy creations and everyone in the room can see them.
- When a match ends, its result keeps what it was played on, if the game says how with `creationFrom`. Only the players of that match can copy it.
- Maps and decks use the same pages to list, edit and share. A saved preset can be changed and renamed by its id. Only saving in a room replaces one with the same name.
- Copying never replaces anything. If the name is taken, the copy gets a number.

## Consequences

- Matches from before this change can't be copied.
- Each Sheep for Brick result takes a few kilobytes more in the database.
- Whoever has a link can pass it on.

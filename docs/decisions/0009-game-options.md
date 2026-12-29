# 0009: How games are set up

**Status:** Accepted, 2026-12-25

## Decision

- Each game lists its own options: switches, whole numbers with a smallest and largest value, and lists to choose from. The room shows whatever the game lists, so a new game gets a setup screen without extra work.
- Options can be grouped under a heading.
- The options are saved with the room, so they stay the same for the next match.
- Only the host can change them, and not during a match. The server checks every value, and changes one option at a time so that two quick changes both count.
- Everyone in the room sees the options before the match starts, and can read them during it.
- When a match starts, the game keeps what it needs in its own saved state.
- The options can decide how many people can play. The host can't choose something that leaves out players who are already in the room.

## Consequences

- An option added later starts at its default in existing rooms. A saved value that is no longer allowed goes back to the default.
- Matches that started before an option existed must still work without it.
- Larger choices, such as picking a map, will need a new kind of option.

## Added later

- An option can also be a whole piece of data, such as a deck of cards. The game checks it, and brings its own control for the room.
- Players can save such a choice under a name and use it again in any room. It belongs to their account and only they see it. The room keeps its own copy, so changing or deleting a saved one changes nothing there.

# Watching Moja

A draft to agree before anyone builds it. Watching already works in every other game ([0020](../decisions/0020-spectators.md)). Moja is the only one left out, because it needs choices that the others didn't.

**Status:** draft, with four questions below to answer
**Once agreed:** move the rules into [the Moja spec](moja.md) and delete this file

## What stays the same

Everything in 0020 and [0023](../decisions/0023-chat.md) applies without changes: who can watch, the host's switch, the list of public matches, at most 10 people watching, and reading the chat without writing in it.

## What people watching see

| They see                                                        | They don't see                           |
| --------------------------------------------------------------- | ---------------------------------------- |
| The top card, the colour, the direction and whose turn it is    | Any cards in a hand during a round       |
| How many cards each player holds, and how many are left to draw | Which cards someone drew                 |
| What is waiting for the next player, such as a stack            | That someone could jump in               |
| Who called "Moja!", the game log, points and the turn timer     | That someone forgot to call (question 1) |
| Everyone's remaining cards once a round ends, as players do     | The order of the draw pile               |

They have no buttons for playing: no drawing, "Moja!", catching, keeping or "Next round". The match never waits for them.

## What has to change

- **The view.** `viewFor` fails for the seat `SPECTATOR` during a round, because it looks up a hand that doesn't exist. It should give an empty hand and nothing to play.
- **Catching.** `canCatch` is hidden only from the player who forgot, so it would be sent to people watching. This is question 1.
- **The seats.** The list of players starts after your own seat. With -1 as the seat it leaves out the last player. This is question 2.
- **The bottom bar.** It would show a sheep as the picture, "0 points", and buttons that do nothing.
- **The switch.** `spectators: true` turns on the host's setting, the Watch button and the list of matches. Nothing saved changes, so the version of the game stays the same.

The server needs no changes.

## Open questions

### 1. Are people watching told that someone forgot to call "Moja!"?

The other players get a Catch button. The player who forgot is told nothing, on purpose.

- **No (recommended).** Someone watching could be talking to the player who forgot. 0020 says that watching shows nothing that is hidden from any player. They can still work it out, as the player can: one card left, and no "Moja!" beside it.
- **Yes.** More fun to watch, but a friend can warn the player in time. It needs an exception to 0020.

### 2. Where does everyone sit on the screen?

A player sees themselves at the bottom and the others around the table. Someone watching has no seat.

- **Everyone around the table, and only the status at the bottom (recommended).** Dibs does this too. Nobody gets a special place, and everyone keeps the same card count, "Next" and "Moja!" marks. The table then holds up to 10 players instead of 9, so check that on a phone.
- **The first player at the bottom, without their cards.** Trix does this. It needs no extra room, but the bottom bar has to learn to show someone else's card count and marks.

### 3. Can someone who left the match watch the rest?

Moja carries on when someone leaves ([0015](../decisions/0015-leaving-a-match.md)). They can't play again in that match. Being removed by the host is different: that always stops them from watching.

- **Yes (recommended).** This is how the server works now, so Dibs already allows it. Their cards went back into the draw pile, and they see only what is public. They can also take a seat in the next match.
- **No.** The server would have to remember who left. It would change Dibs too, and a second account gets around it.

### 4. Is watching on from the start in Moja rooms that already exist?

Every room has the setting saved as on, but Moja hosts have never been shown it. On the day of the release, their rooms can be watched, including matches in progress. Public ones are also listed.

- **Yes, and say so in the changelog (recommended).** It matches the other games. Hands stay hidden, players see who is watching, and the host can turn it off during a match.
- **No, turn it off in existing Moja rooms once.** Nobody is surprised, but it takes a database migration for rooms that mostly close within a day anyway.

## Checks before it is done

- The shared test in the catalog covers Moja as soon as `spectators` is on. Its saved matches have nobody who forgot to call, so it would miss question 1. Moja needs its own test for that.
- Tests of Moja's view for `SPECTATOR`: during a round, after a draw that can be played, with a matching card to jump in with, between rounds and after the match.
- Moja joins the other games in `e2e/spectators.spec.ts`, which also checks both phone sizes. Add a table of 10.
- The roadmap is ticked, and the changelog says that Moja can be watched.

## Not part of this

- Writing in the chat while watching. 0023 decided against it.
- A delay, or showing hands to people watching. 0020 decided against both.
- More than 10 people watching.

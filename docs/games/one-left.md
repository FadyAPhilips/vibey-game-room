# One Left

Our own version of the classic colour-and-number shedding game. We use our own name, artwork and wording, never the original's. The name "One Left" is _(proposed)_: it is also what you call when you are down to one card.

**Players:** 2 to 10
**Status:** idea

Lines marked _(proposed)_ are our suggestion and have not been agreed yet.

## Goal and end of game

Get rid of all your cards. The first player to do so wins the round at once, whatever their last card was.

The host chooses how long a match lasts _(proposed)_:

- **One round** (the default): whoever goes out first wins the match.
- **First to 200, 300 or 500 points:** the winner of each round scores the cards left in everyone else's hands, and a new round is dealt until someone reaches the target.

| Card in an opponent's hand | Points         |
| -------------------------- | -------------- |
| Number                     | Its own number |
| Skip, reverse, draw two    | 20             |
| Wild, wild draw four       | 50             |

If the last card was a draw two or wild draw four, the next player takes those cards before the points are counted.

## Cards

One deck has 108 cards. With 7 or more players, two decks are shuffled together, so that the draw pile does not run dry _(proposed)_.

| Card           | In one deck                          | Effect                                                               |
| -------------- | ------------------------------------ | -------------------------------------------------------------------- |
| Number, 0 to 9 | 76: per colour, one 0, two of 1 to 9 | None                                                                 |
| Skip           | 8: two per colour                    | The next player misses their turn                                    |
| Reverse        | 8: two per colour                    | Play changes direction. With 2 players it is a skip                  |
| Draw two       | 8: two per colour                    | The next player takes 2 cards and misses their turn                  |
| Wild           | 4                                    | You choose the colour                                                |
| Wild draw four | 4                                    | You choose the colour. The next player takes 4 and misses their turn |

Each colour also has its own symbol, so nobody has to tell the colours apart to play _(proposed)_.

## Setup

1. Seats are shuffled, and each player is dealt 7 cards.
2. The top card of the draw pile starts the discard pile. If it is not a number, it goes back in at random and another is turned over _(proposed)_.
3. The first seat starts, going clockwise. In a match to points, the winner of a round starts the next one _(proposed)_.

## Turn order and actions

On your turn, do one of these:

- **Play a card** that matches the top card by colour, number or symbol, or any wild card.
- **Draw one card.** If it can be played, you may play it at once or keep it. Either way your turn is over. You may draw even if you could have played.

Colours for wild cards are chosen as part of playing the card, so nobody waits for a second step.

When the draw pile runs out, the discard pile except its top card is shuffled to make a new one. If there are still not enough cards, players take what there is. If there are none, drawing just ends the turn _(proposed)_.

### Calling "One left!"

- When you play your second-to-last card, you must call "One left!". You can press the button just before playing that card, or after it until someone catches you.
- Anyone else can catch you if you have not called. You then take 2 cards.
- It is too late to catch you once the next player has played or drawn. That includes someone jumping in.
- If a call and a catch come at nearly the same moment, the one that reaches the server first counts.
- The game does not remind you that you forgot _(proposed)_.
- Getting down to one card by a swap needs no call _(proposed)_.

### Out of turn

Calling, catching and, with that house rule on, jumping in.

### Turn timer

Off by default. The host can choose 15 seconds, 30 seconds or 1 minute _(proposed)_. When time runs out, you draw a card, or take the whole stack if one is waiting for you, and your turn ends. If you had already drawn, you keep the card. Being caught or calling does not restart the time.

## Hidden information

| Everyone sees                                              | Only the owner sees     |
| ---------------------------------------------------------- | ----------------------- |
| The top card, the current colour and the direction         | The cards in their hand |
| How many cards each player holds                           | Which cards they drew   |
| How many cards are left to draw, and the size of any stack |                         |
| Who has called "One left!"                                 |                         |

- Nobody sees the order of the draw pile.
- After a swap, each player sees only their new hand.
- Everyone's remaining cards are shown when a round ends _(proposed)_.
- With jump-in on, the game must not reveal who holds a matching card.

## House rules

Each is set by the host before starting. The defaults are _(proposed)_.

| Rule               | Always on or lobby option          | Added in version |
| ------------------ | ---------------------------------- | ---------------- |
| Match length       | Lobby option, one round by default | 1                |
| Turn timer         | Lobby option, off by default       | 1                |
| Stacking           | Lobby option, off by default       | 1                |
| Jump-in            | Lobby option, off by default       | 1                |
| Sevens and zeros   | Lobby option, off by default       | 1                |
| Draw until you can | Lobby option, off by default       | 1                |
| Wild draw four     | Lobby option, any time by default  | 1                |

- **Stacking:** answer a draw card with another and pass the total on. The first player who can't or won't takes it all and misses their turn. The host picks same kind only (two on two, four on four), or any draw card on any other. A draw two must still match the current colour, unless it goes on another draw two _(proposed)_.
- **Jump-in:** if you hold exactly the top card, the same colour and the same number or symbol, you can play it out of turn. Play carries on from you. Wild cards can't be used _(proposed)_. If a stack is waiting, only a draw two can jump in, and it adds to the stack _(proposed)_. If two people jump in, the first to reach the server counts.
- **Sevens and zeros:** playing a 7 swaps your hand with a player you choose. Playing a 0 passes every hand one seat in the direction of play. Going out on either wins before anything moves _(proposed)_.
- **Draw until you can:** if you draw, you keep drawing until you get a card you can play. You may then play or keep it _(proposed)_.
- **Wild draw four:** either any time, or only when you have no card of the current colour. In the second case the game enforces it, so there is no bluffing. The original's bluff and challenge is left out for now, as it would make every wild draw four wait for an answer _(proposed)_.

## What the engine needs first

- **Whose turn it is, separately from who may act.** Calling, catching and jumping in are open to everyone. If the game lists only those who can really do so as active, everyone sees who holds a matching card or forgot to call. If it lists everyone, the room says "You can act now" all the time and never "Your turn". So a game needs a way to say whose turn it is.

Several rounds, the timer and the options fit the engine as it is. Late clicks are handled in the rules: a jump-in or catch says which discard it was aimed at, and is refused if the table has moved on.

## Order of work

1. Whose turn it is, in the engine and room
2. Rules and tests: dealing, playing, drawing, action cards and wilds
3. A plain board: hand, piles, other players, choosing a colour. First playable version
4. Calling and catching
5. House rules, turn timer and matches to points
6. Artwork, animations, sounds and a phone layout, with up to 10 players and very large hands

## Open questions

- Are the lines marked _(proposed)_ right?
- Which house rules does our group actually play, and should any be on by default?
- Do we want rules of our own, as in Sheep for Brick? Some ideas:
  - **Chaos mode:** every time play has gone round the table, the current colour changes at random.
  - **The Rogue:** now and then, a random player's hand gains or loses a random card.
  - **Mercy:** anyone who reaches 25 cards is out of the round, which ends long games.
- What should the cards look like?
- If someone leaves, the match ends for everyone ([0008](../decisions/0008-matches.md)). Is that still right with 10 players, or should the others carry on without them?

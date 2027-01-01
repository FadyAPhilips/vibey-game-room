# Dibs

Our own version of the classic property-collecting card game. The rules are exactly those of the original rulebook. The names, places, artwork and wording are our own.

**Players:** 2 to 5 with the standard game, or 6 to 10 with two decks
**Status:** playable, with all the rules below

Lines marked _(ours)_ fill in something the original rulebook does not say.

## Goal and end of game

Be the first to have 3 complete sets of different colours on the table.

You can only win on your own turn. If your third set is completed in someone else's turn, for example by a payment, you win as soon as your turn starts, if you still have all three.

If there is no card left to draw or to play, everyone gets one more turn to move their wilds. Then the most complete sets win, and after that the most in the bank. A tie shares the win _(ours)_. This should almost never happen.

## Cards

One deck has 106 cards. With 6 or more players, two decks are shuffled together and everything else stays the same.

| Kind       | In one deck |
| ---------- | ----------- |
| Money      | 20          |
| Properties | 28          |
| Wild       | 11          |
| Rent       | 13          |
| Actions    | 34          |

Every card has a value, for paying with, except the wild of any colour.

**Money:** six 1s, five 2s, three 3s, three 4s, two 5s and one 10.

**Properties:** each colour is a part of town, with its own symbol, so nobody has to tell the colours apart to play.

| Colour     | Part of town  | Places                                | Value of each | Rent with 1, 2, 3, 4 cards |
| ---------- | ------------- | ------------------------------------- | ------------- | -------------------------- |
| Brown      | Coffee corner | Coffee cart, Donut shop               | 1             | 1, 2                       |
| Light blue | Beach         | Ice cream stand, Surf shop, Beach hut | 1             | 1, 2, 3                    |
| Pink       | Night out     | Karaoke bar, Arcade, Bowling alley    | 2             | 1, 2, 4                    |
| Orange     | Food street   | Taco truck, Noodle bar, Pizza place   | 2             | 1, 3, 5                    |
| Red        | Show time     | Cinema, Comedy club, Concert hall     | 3             | 2, 3, 6                    |
| Yellow     | Market        | Flower shop, Book shop, Toy store     | 3             | 2, 4, 6                    |
| Green      | Park          | Tree house, Boat house, Mini golf     | 4             | 2, 4, 7                    |
| Dark blue  | Skyline       | Rooftop pool, Penthouse               | 4             | 3, 8                       |
| Black      | Transit       | Bus, Tram, Ferry, Cable car           | 2             | 1, 2, 3, 4                 |
| Mint       | Essentials    | Wi-Fi, Laundry                        | 2             | 1, 2                       |

A set is complete with every place in that part of town.

**Wild:** each counts as either of its two colours. A set needs at least one card that is not a wild of any colour _(ours)_, and a wild of any colour on its own earns no rent _(ours)_.

| Wild                | Cards | Value |
| ------------------- | ----- | ----- |
| Any colour          | 2     | None  |
| Pink or orange      | 2     | 2     |
| Red or yellow       | 2     | 3     |
| Light blue or brown | 1     | 1     |
| Light blue or black | 1     | 4     |
| Dark blue or green  | 1     | 4     |
| Green or black      | 1     | 4     |
| Mint or black       | 1     | 2     |

**Rent:** two of each pair, worth 1, charge everyone: brown and light blue, pink and orange, red and yellow, green and dark blue, black and mint. Three of any colour, worth 3, charge one player you choose.

**Actions:**

| Card        | Cards | Value | Effect                                                                   |
| ----------- | ----- | ----- | ------------------------------------------------------------------------ |
| Fresh cards | 10    | 1     | Draw 2 cards                                                             |
| Swipe       | 3     | 3     | Take a property from a player, but not from a complete set               |
| Swap        | 3     | 3     | Swap a property with a player, but not from a complete set of either one |
| Takeover    | 2     | 5     | Take a complete set from a player, with its terrace and tower            |
| No way      | 3     | 4     | Cancel what someone does to you. It can be answered with another No way  |
| Pay up      | 3     | 3     | One player pays you 5                                                    |
| Party       | 3     | 2     | Everyone pays you 2                                                      |
| Double rent | 2     | 1     | Doubles a rent card played with it. It counts as a play of its own       |
| Terrace     | 3     | 3     | 3 more rent for a complete set, but not black or mint                    |
| Tower       | 2     | 4     | 4 more rent for a complete set that has a terrace                        |

A set can have one terrace and one tower. Two double rents on one rent card make it four times as much _(ours)_.

## Setup

Everyone is dealt 5 cards. Who starts is random _(ours)_, and play goes clockwise.

## Turn order and actions

1. Draw 2 cards, or 5 if your hand is empty. This happens by itself.
2. Play up to 3 cards, in any order:
   - put money in your bank, or an action or rent card, which is only money from then on
   - put a property or wild on the table
   - use an action or rent card, which then goes to the play pile
3. End your turn. If you hold more than 7 cards, choose which to put at the bottom of the draw pile.

On your turn you can also move wild cards between your colours as often as you like, without using a play. More cards of a colour than its set needs start another set, and that set does not count toward winning. A set with a terrace can't be broken up by moving a wild away _(ours)_.

When the draw pile runs out, the play pile is shuffled to make a new one _(ours)_.

### Paying

- You choose what to pay with, from your bank and your properties, but never from your hand. There is no change.
- If you can't pay it all, you pay everything you have. If you have nothing, you pay nothing. Wilds of any colour can't be used to pay.
- Money goes to the other player's bank, and properties to their table. A wild goes where it helps them most, and they can move it on their turn _(ours)_.
- If a set is no longer complete, its terrace and tower move to its owner's bank as money _(ours)_. They can also be used to pay.

### Out of turn

- When a card is used on you, you answer it: accept or pay, or play a No way. The others wait. If it was used on everyone, all of them answer at the same time.
- A No way protects only the player who plays it, and also cancels a double rent for them _(ours)_. It does not use up a play.
- Everyone has to answer even without a No way, so nobody can tell who holds one _(ours)_. Only someone with nothing to pay with is skipped.

### Leaving

The others carry on ([0015](../decisions/0015-leaving-a-match.md)). The cards of whoever left go to the play pile, and anything waiting for them is cancelled _(ours)_. If only one player is left, that player wins.

### Turn timer

Off by default. The host can choose 30 seconds, 1 minute or 2 minutes. The turn waits while others answer, and they get 20 seconds. When time runs out:

- **On your turn:** it ends, and any cards over the limit go under the draw pile, lowest value first.
- **When answering:** you accept, and pay with money first, then properties, and complete sets last, with as little too much as possible.

## Hidden information

| Everyone sees                               | Only the owner sees     |
| ------------------------------------------- | ----------------------- |
| Banks, properties, terraces and towers      | The cards in their hand |
| How many cards each player holds            | Which cards they drew   |
| The last card played, and how many are left |                         |

- Nobody sees the order of the draw pile.
- The game never says that someone has, or doesn't have, a No way.
- People watching see what everyone sees.

## House rules

The standard game has none. The host can choose:

| Rule        | Always on or lobby option    | Added in version |
| ----------- | ---------------------------- | ---------------- |
| Double game | Lobby option, off by default | 1                |
| Turn timer  | Lobby option, off by default | 1                |

- **Double game:** for 2 to 5 players. Two decks are shuffled together, and it takes 6 complete sets of different colours to win.

## Look and feel

The same rules, made quick and clear to play online:

- Click a card and everything it can do lights up: your bank, your sets, or the players and places it can be used on.
- Cards fly to where they go, and everyone sees who did what to whom, with a sound.
- Paying picks a good answer for you, and you can change it before you confirm.
- Rents, set progress and bank totals are always added up and visible.
- The end of a match shows stats, such as what everyone collected and paid, places taken and No ways played.

## Open questions

None at the moment.

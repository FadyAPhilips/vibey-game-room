# Trix

The trick-taking card game played across Egypt and the Middle East, in a variant with positive tricks and penalties that can be combined. Trix is a traditional game, so the name can stay. We draw our own cards.

**Players:** 4, each for themselves
**Status:** playable, with all the rules below

Lines marked _(proposed)_ are our suggestion and have not been agreed yet.

## Goal and end of game

A game has 4 kingdoms, one owned by each player. After the last one, the highest total wins. A tie shares the win.

If someone leaves, the match ends, as all 4 are needed.

## Setup

- A standard deck of 52 cards, from the ace (high) down to the 2. Everyone gets 13 cards in every deal.
- Whoever is dealt the 7 of hearts in the first deal owns the first kingdom. Ownership then passes to the next player after each kingdom.
- Play goes counter-clockwise.
- There is no doubling. Penalty cards always count at face value.

## Kingdoms

Before each deal of their kingdom is played, the owner looks at their 13 cards and announces one of their remaining contracts, or several negative ones together. Each of the 5 is played exactly once in every kingdom.

| Contract       | How it is played     | Points                                          | Total |
| -------------- | -------------------- | ----------------------------------------------- | ----- |
| King of hearts | Tricks               | -75 for taking the king of hearts               | -75   |
| Queens         | Tricks               | -25 for each queen taken                        | -100  |
| Diamonds       | Tricks               | -10 for each diamond taken                      | -130  |
| Collections    | Tricks               | +15 for each trick won                          | +195  |
| Trix           | Getting rid of cards | +200, +150, +100 and +50, in order of finishing | +500  |

A kingdom takes 5 deals, or 3 or 4 when negative contracts are played together. All 4 kingdoms are always played, as it is meant to be a long game. The four scores of a finished kingdom add up to +390, and those of a whole game to +1,560. The tests should check both.

## Contracts with tricks

- The owner leads the first trick. There are no trumps.
- Whoever leads may play any card in their hand, in every contract. Leading a queen when someone probably holds a higher card is part of the game, and so is leading a low diamond.
- Players must follow the suit that was led if they can, and may play anything if they can't. The highest card of that suit wins the trick and leads the next.
- The king of hearts is no exception: its holder decides when to throw it, also when they can't follow suit.
- A negative contract ends as soon as all its penalty cards have been taken. Collections always goes on for all 13 tricks.

### Playing negative contracts together

- The owner can play any of the king of hearts, queens and diamonds in one deal: just one, any two, or all three. Those not chosen are played in later deals, alone or together.
- Collections and Trix are always played alone.
- Penalties add up: with queens and diamonds together, the queen of diamonds counts -35. All three together are worth -305.
- The deal ends once every penalty card of the chosen contracts has been taken.

## Trix

- The owner goes first. On their turn, a player must play one card if they can, and passes if they can't.
- Only a jack can start a suit. From there, the suit is built up to the ace and down to the 2, one card at a time.
- Players score in the order they get rid of their last card. The deal ends once three have.
- Passing happens by itself.

## Hidden information

Everyone sees the contract, the cards on the table, the last trick until the next card is led, the scores, and how many cards each player holds. Nobody sees another player's hand, and the game does not show which penalty cards are gone: counting them is part of the game.

## Between deals and turn timer

- After each deal, everyone sees the scores. The next deal starts once everyone is ready, or after 30 seconds.
- The last contract of a kingdom is announced by itself, as there is nothing to choose.
- The turn timer is off by default. The host can choose 15 seconds, 30 seconds or 1 minute, and choosing a contract gets at least 30 seconds _(proposed)_. When time runs out, the server picks a card or contract at random.

# Trix

The trick-taking card game played across Egypt and the Middle East, in a variant with positive tricks and a penalty combo. Trix is a traditional game, so the name can stay. We draw our own cards.

**Players:** 4, each for themselves
**Status:** idea. The rules are agreed, apart from the open questions

## Goal and end of game

A game has 4 kingdoms, one owned by each player. After the last one, the highest total wins.

## Setup

- A standard deck of 52 cards, from the ace (high) down to the 2. Everyone gets 13 cards in every deal.
- Whoever is dealt the 7 of hearts in the first deal owns the first kingdom. Ownership then passes to the next player after each kingdom.
- Play goes counter-clockwise.
- There is no doubling. Penalty cards always count at face value.

## Kingdoms

Before each deal of their kingdom is played, the owner looks at their 13 cards and announces one of their remaining contracts. Each of the 5 is played exactly once in every kingdom.

| Contract       | How it is played     | Points                                          | Total |
| -------------- | -------------------- | ----------------------------------------------- | ----- |
| King of hearts | Tricks               | -75 for taking the king of hearts               | -75   |
| Queens         | Tricks               | -25 for each queen taken                        | -100  |
| Diamonds       | Tricks               | -10 for each diamond taken                      | -130  |
| Collections    | Tricks               | +15 for each trick won                          | +195  |
| Trix           | Getting rid of cards | +200, +150, +100 and +50, in order of finishing | +500  |

A kingdom takes 5 deals, or 3 with the penalty combo. All 4 kingdoms are always played, as it is meant to be a long game. The four scores of a finished kingdom add up to +390, and those of a whole game to +1,560. The tests should check both.

## Contracts with tricks

- The owner leads the first trick. There are no trumps.
- Players must follow the suit that was led if they can, and may play anything if they can't. The highest card of that suit wins the trick and leads the next.
- **King of hearts:** nobody may lead hearts until a heart has been played, unless they hold only hearts. A player who can't follow suit and holds the king of hearts must play it.
- **Diamonds:** nobody may lead diamonds until one has been played, unless they hold only diamonds.
- A negative contract ends as soon as all its penalty cards have been taken. Collections always goes on for all 13 tricks.

### Penalty combo

- The owner can call it if they have played none of the king of hearts, queens and diamonds in this kingdom. It plays all three in one deal, for -305 in total.
- Penalties add up: the queen of diamonds counts -35.
- The deal ends once the king of hearts, all 4 queens and all 13 diamonds have been taken.

## Trix

- The owner goes first. On their turn, a player must play one card if they can, and passes if they can't.
- Only a jack can start a suit. From there, the suit is built up to the ace and down to the 2, one card at a time.
- Players score in the order they get rid of their last card.

## Hidden information

Everyone sees the contract, the cards on the table, the scores, and how many cards each player holds. Nobody sees another player's hand.

## Open questions

Each has a suggestion, which has not been agreed yet.

- **Which rules on leading and the king of hearts apply in the combo?** All of them: hearts and diamonds both have to be broken, and the king must be thrown away when possible.
- **What if a player holds only hearts and diamonds in the combo, and neither is broken?** They may lead either.
- **What if two players tie for the highest total?** They share the win.
- **What happens when someone leaves?** The match ends, as all 4 are needed.

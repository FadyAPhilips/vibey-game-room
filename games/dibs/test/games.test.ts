import { IllegalMove, readOptions, SPECTATOR } from '@vibey/engine';
import { expect, test } from 'vitest';
import { cardOf, DISTRICTS, districtsOf, isPlace } from '../src/cards.ts';
import { dibs, type State } from '../src/index.ts';
import { suggestPayment } from '../src/payment.ts';
import { isComplete } from '../src/piles.ts';
import { allCards, move, seeded } from './table.ts';

type Dice = ReturnType<typeof seeded>;
const pick = <T>(items: readonly T[], dice: Dice) => items[dice.int(items.length)] as T;

/** Something this player might do. The rules may still forbid it. */
function attempt(state: State, seat: number, dice: Dice): unknown {
  const { pending, hands, banks, piles } = state;
  const hand = hands[seat] ?? [];
  if (pending) {
    const target = pick(pending.open, dice).seat;
    if (dice.int(2)) return { type: 'noWay', target };
    if (pending.effect.type !== 'charge' || seat === pending.by) return { type: 'accept', target };
    const { amount } = pending.effect;
    return { type: 'pay', cards: suggestPayment(banks[seat] ?? [], piles[seat] ?? [], amount) };
  }
  if (state.playsLeft === 0 || hand.length === 0 || dice.int(12) === 0) {
    return { type: 'end', discards: dice.shuffle(hand).slice(0, Math.max(0, hand.length - 7)) };
  }
  const placed = (piles[seat] ?? []).flatMap(({ cards }) => cards);
  if (placed.length > 0 && dice.int(10) === 0) {
    return { type: 'move', card: pick(placed, dice), district: pick(DISTRICTS, dice) };
  }
  const card = pick(hand, dice);
  if (isPlace(card)) return { type: 'place', card, district: pick(districtsOf(card), dice) };
  if (cardOf(card).type === 'money' || dice.int(3) === 0) return { type: 'bank', card };
  const all = piles.flat();
  return {
    type: 'play',
    card,
    district: pick(districtsOf(card).length > 0 ? districtsOf(card) : DISTRICTS, dice),
    target: dice.int(hands.length),
    take: all.length > 0 ? pick(pick(all, dice).cards, dice) : null,
    give: placed.length > 0 ? pick(placed, dice) : null,
    pile: all.length > 0 ? pick(all, dice).id : null,
    doubles: [],
  };
}

test.each([
  [2, {}],
  [2, { doubleGame: true }],
  [5, {}],
  [5, { doubleGame: true }],
  [10, {}],
])('games of %i with %j finish, and no card is ever lost', (players, chosen) => {
  let wins = 0;
  for (let game = 0; game < 6; game++) {
    const dice = seeded(players * 100 + game);
    let state = dibs.setup(players, dice, readOptions(dibs.options, chosen));
    const all = allCards(state);
    for (let moves = 1; !dibs.winners(state); moves++) {
      expect(moves).toBeLessThan(10_000);
      const before = JSON.stringify(state);
      const seat = pick(dibs.active(state), dice);
      let next = state;
      if (moves % 97 === 0) next = dibs.timeUp?.(state, dice) as State;
      else if (players > 5 && moves % 701 === 0) next = dibs.leave?.(state, seat, dice) as State;
      else {
        try {
          next = move(state, seat, attempt(state, seat, dice));
        } catch (error) {
          expect(error).toBeInstanceOf(IllegalMove);
        }
      }
      expect(JSON.stringify(state)).toBe(before);
      state = next;
      if (allCards(state).join() !== all.join()) throw new Error('Cards were lost or copied.');
      for (const pile of state.piles.flat()) {
        const isBuilt = pile.terrace !== null || pile.tower !== null;
        if (pile.cards.length === 0 || (isBuilt && !isComplete(pile))) throw new Error('Bad pile');
      }
      expect(dibs.viewFor(state, SPECTATOR).hand).toEqual([]);
    }
    if (state.news.at(-1)?.type === 'win') wins++;
  }
  expect(wins).toBeGreaterThan(0);
});

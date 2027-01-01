import { isJoker, totalOf, worthOf } from './cards.ts';
import { buildingsOn, isComplete, type Pile } from './piles.ts';

/** Everything someone could pay with. */
export const payableFrom = (bank: number[], piles: Pile[]) => [
  ...bank,
  ...piles.flatMap((pile) => [
    ...pile.cards.filter((card) => !isJoker(card)),
    ...buildingsOn(pile),
  ]),
];

/** The cards that come closest to the amount without going under it, and the fewest of those. */
function closest(cards: number[], amount: number): number[] {
  const byTotal = new Map<number, number[]>([[0, []]]);
  for (const card of cards) {
    for (const [total, chosen] of [...byTotal]) {
      // More cards than needed never help.
      if (total >= amount) continue;
      const sum = total + worthOf(card);
      const known = byTotal.get(sum);
      if (!known || known.length > chosen.length + 1) byTotal.set(sum, [...chosen, card]);
    }
  }
  const least = Math.min(...[...byTotal.keys()].filter((total) => total >= amount));
  return byTotal.get(least) ?? [];
}

/** A good way to pay: money first, then loose places, and complete sets last. */
export function suggestPayment(bank: number[], piles: Pile[], amount: number): number[] {
  const from = (some: Pile[]) => payableFrom([], some);
  const groups = [
    bank,
    from(piles.filter((pile) => !isComplete(pile))),
    from(piles.filter(isComplete)),
  ];
  const paid: number[] = [];
  for (const cards of groups) {
    const due = amount - totalOf(paid);
    if (totalOf(cards) >= due) return [...paid, ...closest(cards, due)];
    paid.push(...cards);
  }
  return paid;
}

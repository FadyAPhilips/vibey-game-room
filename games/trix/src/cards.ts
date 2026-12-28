/** A standard deck of 52, numbered suit by suit, from the 2 up to the ace. */
export type Card = number;

export const SUITS = ['spades', 'hearts', 'clubs', 'diamonds'] as const;
export type Suit = (typeof SUITS)[number];

export const LOWEST = 2;
export const JACK = 11;
export const QUEEN = 12;
export const KING = 13;
export const ACE = 14;
const PER_SUIT = 13;

export const DECK: Card[] = Array.from({ length: SUITS.length * PER_SUIT }, (_, card) => card);

export const cardOf = (suit: Suit, rank: number): Card =>
  SUITS.indexOf(suit) * PER_SUIT + rank - LOWEST;
export const suitOf = (card: Card) => SUITS[Math.floor(card / PER_SUIT)] as Suit;
export const rankOf = (card: Card) => (card % PER_SUIT) + LOWEST;

export const KING_OF_HEARTS = cardOf('hearts', KING);

const NAMES: Record<number, string> = {
  [JACK]: 'jack',
  [QUEEN]: 'queen',
  [KING]: 'king',
  [ACE]: 'ace',
};
/** Such as "queen of hearts" or "7 of clubs". */
export const nameOf = (card: Card) => `${NAMES[rankOf(card)] ?? rankOf(card)} of ${suitOf(card)}`;
/** What is printed on the card, such as "Q" or "7". */
export const signOf = (rank: number) => NAMES[rank]?.[0]?.toUpperCase() ?? String(rank);

/** By suit, red and black in turn, with the highest first. */
export const sorted = (cards: Card[]) =>
  [...cards].sort(
    (a, b) => SUITS.indexOf(suitOf(a)) - SUITS.indexOf(suitOf(b)) || rankOf(b) - rankOf(a),
  );

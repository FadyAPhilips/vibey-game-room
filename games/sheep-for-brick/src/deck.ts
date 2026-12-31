import type { OptionData } from '@vibey/engine';

/** The cards of the classic game, which are always there unless the host takes them out. */
export const ORIGINAL_CARDS = ['knight', 'point', 'roads', 'plenty', 'monopoly'] as const;
/** Our own, which the host can add. In the order to show them. */
export const CUSTOM_CARDS = [
  'deny',
  'personal',
  'thief',
  'demolish',
  'loaded',
  'festival',
  'tax',
  'surveyor',
  'fleet',
  'spy',
  'masquerade',
] as const;
export type OriginalCard = (typeof ORIGINAL_CARDS)[number];
export type CustomCard = (typeof CUSTOM_CARDS)[number];
/** Development cards. Resource cards are just called cards elsewhere. */
export type Card = OriginalCard | CustomCard;
export const ALL_CARDS: readonly Card[] = [...ORIGINAL_CARDS, ...CUSTOM_CARDS];

export const isCustom = (card: Card): card is CustomCard =>
  (CUSTOM_CARDS as readonly Card[]).includes(card);

/** What the host chose. Whatever they didn't set by hand follows from the rest. */
export interface DeckChoice {
  /** Whether our own cards can be in the deck at all. */
  custom: boolean;
  on: CustomCard[];
  /** The numbers set by hand. */
  counts: Partial<Record<Card, number>>;
}

export const USUAL_DECK: DeckChoice = { custom: false, on: [], counts: {} };
/** Of one kind of card, so that nobody can make a match too big to save. */
export const MOST_OF_A_CARD = 200;

/** On the regular map. Larger maps get more, like the original cards do. */
const usualCount = (card: CustomCard) => (card === 'deny' || card === 'personal' ? 4 : 2);

/** The original cards that aren't a knight or a point. */
const SPECIAL = ['roads', 'plenty', 'monopoly'] as const;

/**
 * How many of each card are in the deck. Knights and points keep the share they have in the map's
 * own deck, rounded down, however many special cards are added.
 */
export function deckFrom(
  { custom, on, counts }: DeckChoice,
  usual: Record<OriginalCard, number>,
): Record<Card, number> {
  const countOf = (card: Card) => {
    if (!isCustom(card)) return counts[card] ?? usual[card];
    if (!custom || !on.includes(card)) return 0;
    return counts[card] ?? Math.floor((usualCount(card) * usual.roads) / 2);
  };
  const deck = Object.fromEntries(ALL_CARDS.map((card) => [card, countOf(card)])) as Record<
    Card,
    number
  >;
  const usualSpecial = SPECIAL.reduce((sum, card) => sum + usual[card], 0);
  const special = [...SPECIAL, ...CUSTOM_CARDS].reduce((sum, card) => sum + deck[card], 0);
  for (const card of ['knight', 'point'] as const) {
    deck[card] = counts[card] ?? Math.floor((usual[card] * special) / usualSpecial);
  }
  return deck;
}

/** The same deck with every number set, so that it doesn't depend on the map any more. */
export function exactDeck(
  choice: DeckChoice,
  usual: Record<OriginalCard, number>,
): DeckChoice & OptionData {
  const deck = deckFrom(choice, usual);
  const cards = ALL_CARDS.filter((card) => !isCustom(card) || deck[card] > 0);
  const counts = Object.fromEntries(cards.map((card) => [card, deck[card]]));
  return { custom: choice.custom, on: choice.on, counts };
}

export const deckSize = (deck: Partial<Record<Card, number>>) =>
  Object.values(deck).reduce((sum, count) => sum + count, 0);

/** Always in the same order, so that equal choices are equal as text. */
export function parseDeck(input: unknown): (DeckChoice & OptionData) | undefined {
  const { custom, on, counts } = (input ?? {}) as Record<string, unknown>;
  if (typeof custom !== 'boolean' || !Array.isArray(on)) return;
  if (typeof counts !== 'object' || counts === null) return;
  const chosen: DeckChoice['counts'] = {};
  for (const card of ALL_CARDS) {
    const count = (counts as DeckChoice['counts'])[card];
    if (count === undefined) continue;
    if (!Number.isInteger(count) || count < 0 || count > MOST_OF_A_CARD) return;
    chosen[card] = count;
  }
  return { custom, on: CUSTOM_CARDS.filter((card) => on.includes(card)), counts: chosen };
}

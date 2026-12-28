import type { Card, Color, Face } from './index.ts';
import { aboutSpecial, SPECIALS, type Special } from './specials.ts';

export const COLORS = ['red', 'green', 'blue', 'yellow'] as const;
export const NUMBERS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
export const ACTIONS = ['skip', 'reverse', 'draw two'] as const;
export const WILDS = ['wild', 'wild draw four'] as const;

const FACES: readonly Face[] = [
  ...NUMBERS,
  ...ACTIONS,
  ...WILDS,
  ...SPECIALS.map(({ face }) => face),
];
const SPECIAL_COPIES = 2;

export const isNumber = ({ face }: Card) => (NUMBERS as readonly Face[]).includes(face);
export const isWild = ({ color }: Card) => color === null;

/** One deck has 108 cards, and there are 2 of every special card in the game. */
export function createCards(decks: number, specials: Special[] = []): Card[] {
  const kinds: Omit<Card, 'id'>[] = [];
  for (let deck = 0; deck < decks; deck++) {
    for (const color of COLORS) {
      kinds.push({ color, face: '0' });
      for (const face of [...NUMBERS.slice(1), ...ACTIONS]) {
        kinds.push({ color, face }, { color, face });
      }
    }
    for (const face of WILDS) {
      for (let i = 0; i < 4; i++) kinds.push({ color: null, face });
    }
  }
  for (const face of specials) {
    for (let i = 0; i < SPECIAL_COPIES; i++) kinds.push({ color: null, face });
  }
  return kinds.map((kind, id) => ({ id, ...kind }));
}

/** Whether a card can go on the top card, given the colour being played. */
export const matches = (card: Card, top: Card, color: Color) =>
  isWild(card) || card.color === color || card.face === top.face;

/** How many cards the next player gets from it, which is also how high it counts in a stack. */
export const DRAWS: Partial<Record<Face, number>> = {
  'draw two': 2,
  'wild draw four': 4,
  'reverse +4': 4,
  '+8': 8,
};

const ACTION_POINTS = 20;
const WILD_POINTS = 50;
const SPECIAL_POINTS = 75;

/** What a card costs whoever still holds it at the end of a round. */
export function pointsFor(card: Card): number {
  if (isNumber(card)) return Number(card.face);
  if (!isWild(card)) return ACTION_POINTS;
  return aboutSpecial(card.face) ? SPECIAL_POINTS : WILD_POINTS;
}

/** What a card does when played on the last one: a mirror becomes a copy of it. */
export const actsAs = (card: Card, last: Card): Card =>
  card.face === 'mirror' ? { ...last, id: card.id } : card;

/** Such as "green 7" or "wild draw four". */
export const nameOf = ({ color, face }: Card) => (color ? `${color} ${face}` : face);

/** For showing a hand: by colour, then number, with wild cards last. */
export function sorted(cards: Card[]): Card[] {
  const place = ({ color, face, id }: Card) =>
    (color ? COLORS.indexOf(color) : COLORS.length) * 100_000 + FACES.indexOf(face) * 1000 + id;
  return cards.toSorted((a, b) => place(a) - place(b));
}

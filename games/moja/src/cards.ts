import type { Card, Color, Face } from './index.ts';

export const COLORS = ['orange', 'pink', 'teal', 'purple'] as const;
export const NUMBERS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
export const ACTIONS = ['skip', 'reverse', 'draw two'] as const;
export const WILDS = ['wild', 'wild draw four'] as const;

const FACES: readonly Face[] = [...NUMBERS, ...ACTIONS, ...WILDS];

export const isNumber = ({ face }: Card) => (NUMBERS as readonly Face[]).includes(face);
export const isWild = ({ color }: Card) => color === null;

/** One deck has 108 cards. */
export function createCards(decks: number): Card[] {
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
  return kinds.map((kind, id) => ({ id, ...kind }));
}

/** Whether a card can go on the top card, given the colour being played. */
export const matches = (card: Card, top: Card, color: Color) =>
  isWild(card) || card.color === color || card.face === top.face;

/** Whether a card can be put on a waiting stack: equal or higher, whatever the colour. */
export const answers = (card: Card, top: Card) =>
  card.face === 'wild draw four' || (card.face === 'draw two' && top.face === 'draw two');

/** Such as "teal 7" or "wild draw four". */
export const nameOf = ({ color, face }: Card) => (color ? `${color} ${face}` : face);

/** For showing a hand: by colour, then number, with wild cards last. */
export function sorted(cards: Card[]): Card[] {
  const place = ({ color, face, id }: Card) =>
    (color ? COLORS.indexOf(color) : COLORS.length) * 100_000 + FACES.indexOf(face) * 1000 + id;
  return cards.toSorted((a, b) => place(a) - place(b));
}

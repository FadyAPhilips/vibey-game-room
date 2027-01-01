import { ABOUT, type District, districtsOf, isJoker, sizeOf } from './cards.ts';

const TERRACE_RENT = 3;
const TOWER_RENT = 4;

/** Places of one colour on the table. */
export interface Pile {
  id: number;
  district: District;
  cards: number[];
  /** The cards built on it. */
  terrace: number | null;
  tower: number | null;
}

export const isComplete = ({ district, cards }: Pile) =>
  cards.length === sizeOf(district) && !cards.every(isJoker);

export const buildingsOn = ({ terrace, tower }: Pile) =>
  [terrace, tower].filter((card) => card !== null);

export function rentOf(pile: Pile) {
  if (pile.cards.every(isJoker)) return 0;
  const rent = ABOUT[pile.district].rents[pile.cards.length - 1] ?? 0;
  return rent + (pile.terrace === null ? 0 : TERRACE_RENT) + (pile.tower === null ? 0 : TOWER_RENT);
}

/** The colours someone has a complete set of. */
export const completeIn = (piles: Pile[]) => [
  ...new Set(piles.filter(isComplete).map(({ district }) => district)),
];

export function canBuild(pile: Pile, building: 'terrace' | 'tower') {
  if (!isComplete(pile) || pile.district === 'black' || pile.district === 'mint') return false;
  return building === 'terrace'
    ? pile.terrace === null
    : pile.terrace !== null && pile.tower === null;
}

/**
 * Keeps each colour in as few piles as it fits in, and takes away what was built on a pile that is
 * no longer complete.
 */
export function tidy(piles: Pile[]): { piles: Pile[]; loose: number[] } {
  const tidied = piles.map((pile) => ({ ...pile }));
  for (const district of new Set(piles.map((pile) => pile.district))) {
    const open = tidied
      .filter((pile) => pile.district === district && !isComplete(pile))
      // What is built on one may be saved by a spare card.
      .sort((a, b) => buildingsOn(b).length - buildingsOn(a).length);
    const cards = open
      .flatMap((pile) => pile.cards)
      // A set needs at least one card that isn't a joker.
      .sort((a, b) => Number(isJoker(a)) - Number(isJoker(b)));
    for (const pile of open) pile.cards = cards.splice(0, sizeOf(district));
  }
  const loose: number[] = [];
  for (const pile of tidied) {
    if (!isComplete(pile)) {
      loose.push(...buildingsOn(pile));
      pile.terrace = null;
      pile.tower = null;
    } else if (pile.terrace === null && pile.tower !== null) {
      loose.push(pile.tower);
      pile.tower = null;
    }
  }
  return { piles: tidied.filter(({ cards }) => cards.length > 0), loose };
}

/** `id` is for the new pile, if the card needs one. */
export const withCard = (piles: Pile[], card: number, district: District, id: number) =>
  tidy([...piles, { id, district, cards: [card], terrace: null, tower: null }]).piles;

/** Where a card helps its new owner most. */
export function bestDistrict(piles: Pile[], card: number): District {
  const scoreOf = (district: District) => {
    const after = withCard(piles, card, district, -1);
    const rent = after.reduce((sum, pile) => sum + rentOf(pile), 0);
    return completeIn(after).length * 100 + rent;
  };
  return districtsOf(card).reduce((best, district) =>
    scoreOf(district) > scoreOf(best) ? district : best,
  );
}

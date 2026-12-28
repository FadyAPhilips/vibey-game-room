import { type Card, KING_OF_HEARTS, QUEEN, rankOf, suitOf } from './cards.ts';

/** The five that every kingdom plays. */
export const CONTRACTS = ['king', 'queens', 'diamonds', 'collections', 'trix'] as const;
export type Contract = (typeof CONTRACTS)[number];

/** These cost points, and any of them can be played together in one deal. */
const NEGATIVE: Contract[] = ['king', 'queens', 'diamonds'];
export const isNegative = (contract: Contract) => NEGATIVE.includes(contract);

/** Whether these can be played in one deal. */
export const canCombine = (contracts: Contract[]) =>
  contracts.length === 1 || (contracts.length > 1 && contracts.every(isNegative));

export const TRICK_POINTS = 15;
/** For getting rid of all cards first, second, third and last. */
export const TRIX_POINTS = [200, 150, 100, 50];

/** What taking this card costs. A card can count for several contracts at once. */
export function penaltyOf(contracts: Contract[], card: Card) {
  let points = 0;
  if (contracts.includes('king') && card === KING_OF_HEARTS) points -= 75;
  if (contracts.includes('queens') && rankOf(card) === QUEEN) points -= 25;
  if (contracts.includes('diamonds') && suitOf(card) === 'diamonds') points -= 10;
  return points;
}

export const ABOUT: Record<Contract, { name: string; about: string }> = {
  king: { name: 'King of hearts', about: '−75 for taking it' },
  queens: { name: 'Queens', about: '−25 for each one you take' },
  diamonds: { name: 'Diamonds', about: '−10 for each one you take' },
  collections: { name: 'Collections', about: '+15 for each trick you win' },
  trix: { name: 'Trix', about: '+200, +150, +100, +50 for running out of cards' },
};

/** Such as "King of hearts + Queens". */
export const namesOf = (contracts: Contract[]) =>
  contracts.map((contract) => ABOUT[contract].name).join(' + ');

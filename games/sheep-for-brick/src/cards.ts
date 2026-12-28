import { IllegalMove, type Random } from '@vibey/engine';
import { updateLargestArmy } from './awards.ts';
import type { Hand, State } from './index.ts';
import { addToLog } from './log.ts';
import { RESOURCES, type Resource } from './map.ts';
import { MAPS } from './maps.ts';
import { countCards, isGentle, startMovingRobber } from './robber.ts';
import { canPay, parseHand } from './trade.ts';

/** Development cards. Resource cards are just called cards elsewhere. */
export type Card = 'knight' | 'point' | 'roads' | 'plenty' | 'monopoly';

const REGULAR_DECK = MAPS[0].deck;
export const DECK_SIZE = Object.values(REGULAR_DECK).reduce((sum, count) => sum + count, 0);
export const CARD_COST: Hand = { wood: 0, brick: 0, sheep: 1, wheat: 1, ore: 1 };

export interface HeldCard {
  card: Card;
  /** Bought this turn, so it can't be played yet. */
  isNew: boolean;
}

/** Secret: nobody sees the deck, and players only see their own cards. */
export interface Cards {
  deck: Card[];
  /** By seat. */
  held: HeldCard[][];
}

export type CardMove =
  | { type: 'buy' }
  | { type: 'play'; card: 'knight' | 'roads' }
  | { type: 'play'; card: 'plenty'; take: Hand }
  | { type: 'play'; card: 'monopoly'; resource: Resource };

export function parseCardMove(input: unknown): CardMove | undefined {
  const { type, card, take, resource } = (input ?? {}) as Record<string, unknown>;
  if (type === 'buy') return { type };
  if (type !== 'play') return;
  if (card === 'knight' || card === 'roads') return { type, card };
  const named = RESOURCES.find((option) => option === resource);
  if (card === 'monopoly' && named) return { type, card, resource: named };
  const taken = card === 'plenty' && parseHand(take);
  if (taken) return { type, card: 'plenty', take: taken };
}

/** Matches saved by version 2 or earlier have no cards until this first gives them some. */
export function cardsIn(state: State, random: Random, counts = REGULAR_DECK): Cards {
  state.cards ??= {
    deck: random.shuffle(
      (Object.keys(counts) as Card[]).flatMap((card) => Array<Card>(counts[card]).fill(card)),
    ),
    held: state.hands.map(() => []),
  };
  return state.cards;
}

export const canBuyCard = (state: State, seat: number) =>
  state.phase.name === 'building' &&
  state.turn === seat &&
  (state.cards?.deck.length ?? DECK_SIZE) > 0 &&
  canPay(state.hands[seat], CARD_COST);

/** Whether the rules allow a development card now. It must also be one from an earlier turn. */
export const canPlayCard = (
  { phase, turn, played }: Pick<State, 'phase' | 'turn' | 'played'>,
  seat: number,
) => turn === seat && !played && (phase.name === 'rolling' || phase.name === 'building');

/** How many resources year of plenty gives: fewer than 2 only if the bank has run out. */
export const plentyFrom = (bank: Hand) => Math.min(2, countCards(bank));

/** Applies a card move to a state that may be changed. */
export function applyCardMove(state: State, seat: number, move: CardMove, random: Random) {
  const { deck, held } = cardsIn(state, random);
  const mine = held[seat] as HeldCard[];
  const hand = state.hands[seat] as Hand;
  if (move.type === 'buy') {
    if (!canBuyCard(state, seat)) throw new IllegalMove("You can't buy a development card now.");
    for (const resource of RESOURCES) {
      hand[resource] -= CARD_COST[resource];
      state.bank[resource] += CARD_COST[resource];
    }
    mine.push({ card: deck.pop() as Card, isNew: true });
    addToLog(state, { type: 'buy', seat });
    return;
  }

  if (state.played) throw new IllegalMove('You can only play one development card each turn.');
  if (!canPlayCard(state, seat)) throw new IllegalMove("You can't play a card now.");
  const index = mine.findIndex(({ card, isNew }) => card === move.card && !isNew);
  if (index < 0) throw new IllegalMove("You don't have that card, or you only just bought it.");
  mine.splice(index, 1);
  state.played = true;
  let gained: Hand | null = null;
  const next = state.phase.name === 'rolling' ? 'rolling' : 'building';

  switch (move.card) {
    case 'knight':
      if (isGentle(state)) {
        throw new IllegalMove("Knights can't be played until everyone has had two turns.");
      }
      state.knights ??= state.hands.map(() => 0);
      state.knights[seat] = (state.knights[seat] ?? 0) + 1;
      break;
    case 'roads':
      state.phase = { name: 'roads', left: 2, next };
      break;
    case 'plenty': {
      const count = plentyFrom(state.bank);
      if (count === 0) throw new IllegalMove('The bank has nothing left.');
      if (countCards(move.take) !== count) throw new IllegalMove(`Choose ${count} resources.`);
      if (!canPay(state.bank, move.take)) throw new IllegalMove("The bank doesn't have those.");
      for (const resource of RESOURCES) {
        hand[resource] += move.take[resource];
        state.bank[resource] -= move.take[resource];
      }
      gained = move.take;
      break;
    }
    case 'monopoly': {
      const { resource } = move;
      const total = state.hands.reduce((sum, { [resource]: count }) => sum + count, 0);
      gained = {
        wood: 0,
        brick: 0,
        sheep: 0,
        wheat: 0,
        ore: 0,
        [resource]: total - hand[resource],
      };
      for (const other of state.hands) other[resource] = 0;
      hand[resource] = total;
    }
  }
  addToLog(state, { type: 'play', seat, card: move.card, gained });
  if (move.card === 'knight') {
    updateLargestArmy(state, seat);
    startMovingRobber(state, next);
  }
}

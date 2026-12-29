import { IllegalMove } from '@vibey/engine';
import type { Hand, State, Step } from './index.ts';
import { addToLog } from './log.ts';
import { RESOURCES } from './map.ts';
import { countCards } from './robber.ts';
import { canPay } from './trade.ts';

/** Where the Merchant could go now. Only a knight can move it, and `next` is only set by a knight. */
export const merchantSpotsFor = ({ rules, phase, hexes, merchant }: State): number[] =>
  rules?.merchant && phase.name === 'robbing' && phase.next
    ? hexes.flatMap((_, hex) => (hex === merchant ? [] : [hex]))
    : [];

export function moveMerchant(state: State, hex: number) {
  if (state.phase.name !== 'robbing' || !merchantSpotsFor(state).includes(hex)) {
    throw new IllegalMove("You can't move the Merchant there now.");
  }
  state.merchant = hex;
  state.phase = { name: state.phase.next ?? 'building' };
  addToLog(state, { type: 'merchant', seat: state.turn });
}

/** How many cards this seat must choose now: fewer than they are owed only if the bank runs out. */
export const choiceFor = ({ phase, bank }: Pick<State, 'phase' | 'bank'>, seat: number) =>
  phase.name === 'choosing' ? Math.min(phase.owed[seat] ?? 0, countCards(bank)) : 0;

/** Everyone the Merchant's hex pays chooses their cards, and then the turn goes on. */
export function startChoosing(state: State, owed: number[], next: Step = 'building') {
  const isNeeded = owed.some((count) => count > 0) && countCards(state.bank) > 0;
  state.phase = isNeeded ? { name: 'choosing', owed, next } : { name: next };
}

export function chooseCards(state: State, seat: number, cards: Hand) {
  const { phase } = state;
  const count = choiceFor(state, seat);
  if (phase.name !== 'choosing' || count === 0) {
    throw new IllegalMove("You don't have cards to choose.");
  }
  if (countCards(cards) !== count) throw new IllegalMove(`Choose ${count} resources.`);
  if (!canPay(state.bank, cards)) throw new IllegalMove("The bank doesn't have those.");
  const hand = state.hands[seat] as Hand;
  for (const resource of RESOURCES) {
    hand[resource] += cards[resource];
    state.bank[resource] -= cards[resource];
  }
  addToLog(state, { type: 'choose', seat, cards });
  phase.owed[seat] = 0;
  startChoosing(state, phase.owed, phase.next);
}

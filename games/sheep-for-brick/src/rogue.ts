import type { Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { addToLog } from './log.ts';
import { cardsOf, countCards, isGentle, isProtected, ownersBeside } from './robber.ts';

/** When the Rogue moves: on every roll, each time everyone has had a turn, or on a 7. */
export type RoguePace = 'roll' | 'round' | 'seven';

/**
 * Moves the Rogue to a random hex, where it blocks what the next rolls would give. It also takes a
 * random card for the bank from a random player beside that hex, if anyone there has cards.
 */
export function moveRogue(state: State, random: Random) {
  if (isGentle(state)) return;
  const places = state.hexes.flatMap((_, hex) =>
    hex === state.rogue ||
    hex === state.robber ||
    ownersBeside(state, hex).some((seat) => isProtected(state, seat))
      ? []
      : [hex],
  );
  if (places.length === 0) return;
  state.rogue = places[random.int(places.length)] as number;

  const victims = ownersBeside(state, state.rogue).filter(
    (seat) => countCards(state.hands[seat] as Hand) > 0,
  );
  const victim = victims.length > 0 ? (victims[random.int(victims.length)] as number) : null;
  if (victim === null) {
    addToLog(state, { type: 'rogue', seat: state.turn, victim, resource: null });
    return;
  }
  const hand = state.hands[victim] as Hand;
  const cards = cardsOf(hand);
  const resource = cards[random.int(cards.length)] as keyof Hand;
  hand[resource]--;
  state.bank[resource]++;
  addToLog(state, { type: 'rogue', seat: state.turn, victim, resource });
}

import { IllegalMove, type Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { addToLog } from './log.ts';
import { cardsOf, countCards, isGentle, isProtected, ownersBeside } from './robber.ts';

/** When the Rogue moves: on every roll, each time everyone has had a turn, or on a 7. */
export type RoguePace = 'roll' | 'round' | 'seven';

/** Everywhere the Rogue may go. */
const placesFor = (state: State) =>
  state.hexes.flatMap((_, hex) =>
    hex === state.rogue ||
    hex === state.robber ||
    ownersBeside(state, hex).some((seat) => isProtected(state, seat))
      ? []
      : [hex],
  );

/** Where the player whose turn it is could move it. Only a knight can, and only it sets `next`. */
export const rogueSpotsFor = (state: State): number[] =>
  state.rules?.rogue && state.phase.name === 'robbing' && state.phase.next ? placesFor(state) : [];

/** Moves the Rogue to a random hex. */
export function moveRogue(state: State, random: Random) {
  if (isGentle(state)) return;
  const places = placesFor(state);
  if (places.length > 0) placeRogue(state, places[random.int(places.length)] as number, random);
}

/** Moves it where a player wants, after a knight. */
export function sendRogue(state: State, hex: number, random: Random) {
  if (state.phase.name !== 'robbing' || !rogueSpotsFor(state).includes(hex)) {
    throw new IllegalMove("You can't move the Rogue there now.");
  }
  state.phase = { name: state.phase.next ?? 'building' };
  placeRogue(state, hex, random, true);
}

/**
 * From its new hex the Rogue blocks what the next rolls would give. It also takes a random card for
 * the bank from a random player beside that hex, if anyone there has cards.
 */
function placeRogue(state: State, hex: number, random: Random, isSent = false) {
  state.rogue = hex;
  const sent = isSent && { isSent };

  const victims = ownersBeside(state, state.rogue).filter(
    (seat) => countCards(state.hands[seat] as Hand) > 0,
  );
  const victim = victims.length > 0 ? (victims[random.int(victims.length)] as number) : null;
  if (victim === null) {
    addToLog(state, { type: 'rogue', seat: state.turn, victim, resource: null, ...sent });
    return;
  }
  const hand = state.hands[victim] as Hand;
  const cards = cardsOf(hand);
  const resource = cards[random.int(cards.length)] as keyof Hand;
  hand[resource]--;
  state.bank[resource]++;
  addToLog(state, { type: 'rogue', seat: state.turn, victim, resource, ...sent });
}

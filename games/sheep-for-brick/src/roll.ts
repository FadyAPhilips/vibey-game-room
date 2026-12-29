import type { Random } from '@vibey/engine';
import type { Dice } from './dice.ts';
import type { Hand, Phase, State } from './index.ts';
import { addToLog } from './log.ts';
import { type Hex, layOut, RESOURCES, shuffleTokens } from './map.ts';
import { startChoosing } from './merchant.ts';
import { countCards, startRobbing } from './robber.ts';
import { moveRogue } from './rogue.ts';
import { countMissed } from './stats.ts';
import { handOf, take } from './stock.ts';
import { addTokens } from './trade.ts';

/** From 2 to 12. */
export const TOTALS = 11;

export const isBlocked = ({ robber, rogue }: Pick<State, 'robber' | 'rogue'>, hex: number) =>
  hex === robber || hex === rogue;

/**
 * Gives everyone, or only one seat, what these hexes produce. `choices` is how many cards each seat
 * may still choose from the Merchant's hex, and `missed` what they would have got from blocked ones.
 */
export function produce(state: State, pays: (hex: Hex, index: number) => boolean, only?: number) {
  const { corners } = layOut(state.hexes);
  const gains = state.hands.map(() => handOf(0));
  const choices = state.hands.map(() => 0);
  const missed = state.hands.map(() => 0);
  for (const [corner, { hexes }] of corners.entries()) {
    const building = state.buildings[corner];
    if (!building || (only !== undefined && building.seat !== only)) continue;
    for (const index of hexes) {
      const hex = state.hexes[index] as Hex;
      if (hex.terrain === 'desert' || !pays(hex, index)) continue;
      const count = building.isCity ? 2 : 1;
      if (isBlocked(state, index)) missed[building.seat] = (missed[building.seat] ?? 0) + count;
      else if (index === state.merchant)
        choices[building.seat] = (choices[building.seat] ?? 0) + count;
      else (gains[building.seat] as Hand)[hex.terrain] += count;
    }
  }
  for (const resource of RESOURCES) {
    const owed = gains.filter((gain) => gain[resource] > 0);
    const isShort = owed.reduce((sum, gain) => sum + gain[resource], 0) > state.bank[resource];
    // Too few cards for everyone means nobody gets any, but a single player takes what is left.
    if (isShort)
      for (const gain of owed) gain[resource] = owed.length > 1 ? 0 : state.bank[resource];
    for (const [seat, gain] of gains.entries()) take(state, seat, resource, gain[resource]);
  }
  return { gains, choices, missed };
}

/** Whether the dice were rolled this turn. Until then the latest roll is the last player's. */
export const hasRolled = (phase: Phase) =>
  phase.name !== 'rolling' && !('next' in phase && phase.next === 'rolling');

/** Pays for these dice, and shows and logs them. */
function payFor(state: State, dice: Dice, by?: 'personal' | 'loaded') {
  const rolled = dice[0] + dice[1];
  const only = by === 'personal' ? state.turn : undefined;
  const { gains, choices, missed } = produce(state, ({ token }) => token === rolled, only);
  countMissed(state, missed);
  const matching = state.hexes.flatMap(({ token }, hex) => (token === rolled ? [hex] : []));
  state.roll = {
    dice,
    gains,
    hexes: matching,
    blocked: matching.filter((hex) => isBlocked(state, hex)),
  };
  const hasChoices = choices.some((count) => count > 0);
  addToLog(state, {
    type: 'roll',
    seat: state.turn,
    dice,
    gains,
    ...(hasChoices && { choices }),
    ...(by && { by }),
  });
  return { gains, choices, missed };
}

/** The roll that starts a turn, with everything that follows from it. */
export function roll(state: State, dice: Dice, random: Random, by?: 'loaded') {
  const { turn: seat, rules } = state;
  const rolled = dice[0] + dice[1];
  const isSeven = rolled === 7;
  if (!by) {
    state.rolled ??= Array(TOTALS).fill(0);
    state.rolled[rolled - 2] = (state.rolled[rolled - 2] ?? 0) + 1;
  }
  const { gains, choices, missed } = payFor(state, dice, by);
  if (rules?.catchUp && !isSeven) {
    // Someone whose hex was blocked was not unlucky with the dice.
    for (const [i, gain] of gains.entries()) {
      if (countCards(gain) === 0 && !choices[i] && !missed[i]) addTokens(state, i, 1);
    }
  }
  if (rules?.chaos) {
    state.hexes = shuffleTokens(state.hexes, random);
    addToLog(state, { type: 'chaos', seat });
  }
  // Before anyone counts their cards for discarding.
  const pace = rules?.rogue;
  if (pace === 'roll' || (pace === 'seven' && isSeven)) moveRogue(state, random);
  if (isSeven) startRobbing(state);
  else startChoosing(state, choices);
}

/** An extra roll that only pays the player whose turn it is. Nothing else follows from it. */
export function rollAlone(state: State, dice: Dice) {
  startChoosing(state, payFor(state, dice, 'personal').choices);
}

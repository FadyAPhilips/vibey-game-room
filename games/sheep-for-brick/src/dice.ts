import type { Random } from '@vibey/engine';
import type { State } from './index.ts';

export type Dice = [number, number];

/** With this many left the deck is shuffled again, so nobody can work out the last results. */
const RESHUFFLE_AT = 6;

const allResults = () =>
  Array.from({ length: 36 }, (_, i): Dice => [Math.floor(i / 6) + 1, (i % 6) + 1]);

/** Rolls two dice, or draws from the deck of results when fairer dice is on. */
export function rollDice(state: State, random: Random): Dice {
  if (!state.rules?.fairDice) return [random.int(6) + 1, random.int(6) + 1];
  if (!state.diceDeck || state.diceDeck.length <= RESHUFFLE_AT) {
    state.diceDeck = random.shuffle(allResults());
  }
  return state.diceDeck.pop() as Dice;
}

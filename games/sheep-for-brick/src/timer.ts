import type { Countdown, Random } from '@vibey/engine';
import type { Hand, Move, Piece, State } from './index.ts';
import { RESOURCES } from './map.ts';
import { targetsFor } from './robber.ts';

/** Discarding is one quick choice, so it does not need as long as a turn. */
const DISCARD_SECONDS = 30;

/** Different for every turn, and for both times a player places. */
export const turnIdOf = ({ phase, turn, turnsTaken = 0 }: State) =>
  phase.name === 'placing' ? `place-${phase.round}-${turn}` : `turn-${turnsTaken}`;

export function countdownsFor(state: State): Countdown[] {
  if (!state.turnSeconds) return [];
  const turn = { id: turnIdOf(state), seconds: state.turnSeconds };
  return state.phase.name === 'discarding'
    ? [turn, { id: 'discard', seconds: DISCARD_SECONDS }]
    : [turn];
}

const pick = <T>(items: readonly T[], random: Random) => items[random.int(items.length)] as T;

/** The next step towards the end of the turn, chosen at random where the rules demand a choice. */
export function forcedMove(state: State, spots: Record<Piece, number[]>, random: Random): Move {
  const { phase } = state;
  switch (phase.name) {
    case 'rolling':
      return { type: 'roll' };
    case 'robbing': {
      const { hex, victims } = pick(targetsFor(state), random);
      return { type: 'robber', hex, victim: victims.length > 0 ? pick(victims, random) : null };
    }
    case 'placing':
      if (phase.settlement === null) {
        return { type: 'settlement', corner: pick(spots.settlement, random) };
      }
      return { type: 'road', edge: pick(spots.road, random) };
    case 'roads':
      return { type: 'road', edge: pick(spots.road, random) };
    default:
      return { type: 'end' };
  }
}

export function randomCards(hand: Hand, count: number, random: Random): Hand {
  const cards = random.shuffle(RESOURCES.flatMap((r) => Array(hand[r]).fill(r))).slice(0, count);
  const countOf = (resource: string) => cards.filter((card) => card === resource).length;
  return Object.fromEntries(RESOURCES.map((r) => [r, countOf(r)])) as Hand;
}

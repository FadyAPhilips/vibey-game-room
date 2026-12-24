import type { Game } from '@vibey/engine';

interface State {
  deck: number[];
  hands: number[];
  /** Whether each seat has chosen yet. */
  done: boolean[];
}

interface View {
  myCard: number;
  done: boolean[];
  /** Everyone's card, once the game is over. */
  allCards: number[] | null;
}

/**
 * A small game that uses what tic-tac-toe does not: hidden cards, chance, many players, and
 * everyone choosing at once. Each player keeps their card or swaps it, then the highest card wins.
 */
export const highCard: Game<State, { swap: boolean }, View> = {
  id: 'high-card',
  name: 'High card',
  description: '',
  minPlayers: 2,
  maxPlayers: 10,
  version: 1,
  setup(playerCount, random) {
    const deck = random.shuffle(Array.from({ length: 52 }, (_, card) => 1000 + card));
    return { hands: deck.splice(0, playerCount), deck, done: Array(playerCount).fill(false) };
  },
  active: ({ done }) => done.flatMap((isDone, seat) => (isDone ? [] : [seat])),
  parseMove(input) {
    const swap = (input as { swap?: unknown } | null)?.swap;
    return typeof swap === 'boolean' ? { swap } : undefined;
  },
  applyMove({ deck, hands, done }, seat, { swap }) {
    const [top, ...rest] = deck as [number, ...number[]];
    return {
      deck: swap ? rest : deck,
      hands: swap ? hands.with(seat, top) : hands,
      done: done.with(seat, true),
    };
  },
  viewFor: ({ hands, done }, seat) => ({
    myCard: hands[seat] as number,
    done,
    allCards: done.every(Boolean) ? hands : null,
  }),
  winners: ({ hands, done }) => (done.every(Boolean) ? [hands.indexOf(Math.max(...hands))] : null),
};

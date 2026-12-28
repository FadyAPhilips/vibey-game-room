import { createRandom, playMove } from '@vibey/engine';
import { type Card, type Color, type Face, moja, type State } from '../src/index.ts';
import { type HouseRules, houseRulesFrom } from '../src/options.ts';

/** Positions to try the rules on. */
export const random = createRandom(() => 0);
let ids = 1000;
export const card = (color: Color | null, face: Face): Card => ({ id: ids++, color, face });
export const plain = (count: number) => Array.from({ length: count }, () => card('blue', '9'));

/** A table where a yellow 5 is on top and nobody's spare cards can be played on it. */
export function table(hands: Card[][], changes: Partial<State> = {}): State {
  return {
    hands: hands.map((hand) => [...hand, ...plain(3)]),
    left: [],
    drawPile: plain(20),
    discardPile: [card('yellow', '5')],
    acting: card('yellow', '5'),
    color: 'yellow',
    turn: 0,
    turnsTaken: 0,
    turnSeconds: 0,
    direction: 1,
    drawn: null,
    waiting: null,
    specials: [],
    called: [],
    uncalled: null,
    news: [],
    pointLimit: 0,
    round: 1,
    totals: hands.map(() => 0),
    roundOver: null,
    rules: houseRulesFrom({}),
    ...changes,
    // Keeps this in step with the top card.
    ...(changes.discardPile && { acting: changes.discardPile.at(-1) as Card }),
  };
}
export const move = (state: State, seat: number, input: unknown) =>
  playMove(moja, state, seat, input, random);
export const play = (state: State, seat: number, { id }: Card, color?: Color) =>
  move(state, seat, { type: 'play', card: id, color });
export const rules = (...ids: (keyof HouseRules)[]) => ({
  rules: houseRulesFrom(Object.fromEntries(ids.map((id) => [id, true]))),
});
export const counts = (state: State) => state.hands.map((hand) => hand.length);

export const waitingFor = ({ waiting }: State) => (waiting?.type === 'stack' ? waiting.count : 0);

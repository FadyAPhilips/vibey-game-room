import { createRandom, playMove, readOptions } from '@vibey/engine';
import { DECK, type District, nameOf } from '../src/cards.ts';
import { dibs, type Move, type Pile, type State } from '../src/index.ts';

export function seeded(seed: number) {
  let last = seed + 1;
  return createRandom((max) => {
    last = (last * 48271) % 2147483647;
    return last % max;
  });
}
export const random = seeded(1);

/** The first card with this name, or a later copy of it. */
export function card(name: string, copy = 0) {
  const ids = DECK.flatMap((_, id) => (nameOf(id) === name ? [id] : []));
  const id = ids[copy];
  if (id === undefined) throw new Error(`There is no card called ${name}.`);
  return id;
}
export const cards = (...names: string[]) => {
  const seen: Record<string, number> = {};
  return names.map((name) => {
    seen[name] = (seen[name] ?? -1) + 1;
    return card(name, seen[name]);
  });
};
export const names = (ids: number[] = []) => ids.map(nameOf);

let pileId = 1000;
export const pile = (
  district: District,
  placed: string[],
  built: { terrace?: number; tower?: number } = {},
): Pile => ({
  id: pileId++,
  district,
  cards: cards(...placed),
  terrace: built.terrace ?? null,
  tower: built.tower ?? null,
});

interface Side {
  hand?: string[];
  bank?: string[];
  piles?: Pile[];
}

/** Seat 0 is on their turn, and everyone has just these cards. */
export function table(sides: Side[], chosen = {}): State {
  const state = dibs.setup(sides.length, random, readOptions(dibs.options, chosen));
  return {
    ...state,
    turn: 0,
    playsLeft: 3,
    hands: sides.map(({ hand = [] }) => cards(...hand)),
    banks: sides.map(({ bank = [] }) => cards(...bank)),
    piles: sides.map(({ piles = [] }) => piles),
    news: [],
  };
}

export const move = (state: State, seat: number, input: unknown) =>
  playMove(dibs, state, seat, input, random);
export const play = (state: State, name: string, more: Partial<Move & { type: 'play' }> = {}) =>
  move(state, state.turn, { type: 'play', card: card(name), ...more });
export const accept = (state: State, seat: number, target: number | null = null) =>
  move(state, seat, { type: 'accept', target });
export const noWay = (state: State, seat: number, target: number | null = null) =>
  move(state, seat, { type: 'noWay', target });
export const pay = (state: State, seat: number, ...paid: string[]) =>
  move(state, seat, { type: 'pay', cards: cards(...paid) });

/** What someone has on the table, such as { red: ['Cinema'] }. */
export const onTable = (state: State, seat: number) =>
  Object.fromEntries((state.piles[seat] ?? []).map((one) => [one.district, names(one.cards)]));

export const allCards = ({ hands, banks, piles, drawPile, playPile }: State) =>
  [
    ...hands.flat(),
    ...banks.flat(),
    ...piles
      .flat()
      .flatMap(({ cards: placed, terrace, tower }) => [
        ...placed,
        ...[terrace, tower].filter((one) => one !== null),
      ]),
    ...drawPile,
    ...playPile,
  ].sort((a, b) => a - b);

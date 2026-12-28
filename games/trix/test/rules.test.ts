import { createRandom, playMove, readOptions, SPECTATOR } from '@vibey/engine';
import { expect, test } from 'vitest';
import {
  ACE,
  type Card,
  cardOf,
  DECK,
  JACK,
  KING,
  KING_OF_HEARTS,
  nameOf,
  QUEEN,
  type Suit,
} from '../src/cards.ts';
import { CONTRACTS, type Contract, isNegative } from '../src/contracts.ts';
import { trix as game, type Move, type State } from '../src/index.ts';

function seeded(seed: number) {
  let last = seed + 1;
  return createRandom((max) => {
    last = (last * 48271) % 2147483647;
    return last % max;
  });
}
const start = (seed = 1, chosen = {}) =>
  game.setup(4, seeded(seed), readOptions(game.options, chosen));
const play = (state: State, move: Move, seat = state.turn) =>
  playMove(game, state, seat, move, seeded(1));
const sum = (points: number[]) => points.reduce((total, one) => total + one, 0);

const s = (rank: number) => cardOf('spades', rank);
const h = (rank: number) => cardOf('hearts', rank);
const c = (rank: number) => cardOf('clubs', rank);
const d = (rank: number) => cardOf('diamonds', rank);

const announceOf = (contracts: Contract | Contract[]): Move => ({
  type: 'announce',
  contracts: [contracts].flat(),
});
const ALL_NEGATIVE: Contract[] = ['king', 'queens', 'diamonds'];

/** Seat 0 owns the kingdom and starts this contract, with everyone holding these cards. */
function playing(contracts: Contract | Contract[], hands: Card[][]): State {
  const state = play({ ...start(), owner: 0, turn: 0 }, announceOf(contracts));
  return { ...state, hands, turn: 0 };
}
/** Plays these cards in turn. */
const playAll = (state: State, ...cards: Card[]) =>
  cards.reduce((now, card) => play(now, { type: 'play', card }), state);

test('everyone gets 13 cards, and the 7 of hearts decides who owns the first kingdom', () => {
  const owners = new Set<number>();
  for (let seed = 0; seed < 40; seed++) {
    const state = start(seed);
    expect(state.hands.map((hand) => hand.length)).toEqual([13, 13, 13, 13]);
    expect(state.hands.flat().sort((a, b) => a - b)).toEqual(DECK);
    expect(state.hands[state.owner]).toContain(h(7));
    expect(game.active(state)).toEqual([state.owner]);
    owners.add(state.owner);
  }
  expect(owners.size).toBe(4);
  expect([s(2), h(QUEEN), d(ACE)].map(nameOf)).toEqual([
    '2 of spades',
    'queen of hearts',
    'ace of diamonds',
  ]);
});

test('only the owner announces, and any card may be led', () => {
  for (const contract of ['king', 'queens', 'diamonds', ALL_NEGATIVE, 'collections'] as const) {
    const state = start();
    const other = (state.owner + 1) % 4;
    expect(() => play(state, announceOf(contract), other)).toThrow("isn't your turn");
    expect(() =>
      play(state, { type: 'play', card: state.hands[state.owner]?.[0] as Card }),
    ).toThrow('Choose a contract first');
    const led = play(state, announceOf(contract));
    expect(led.turn).toBe(state.owner);
    expect(game.viewFor(led, state.owner).playable).toEqual(led.hands[state.owner]);
    expect(game.viewFor(led, other).playable).toEqual([]);
  }
});

test('players follow suit, and the highest card of that suit wins and leads', () => {
  let state = playing('collections', [
    [s(5), h(2)],
    [s(9), h(3)],
    [h(ACE), h(4)],
    [s(7), c(ACE)],
  ]);
  state = playAll(state, s(5));
  expect(() => play(state, { type: 'play', card: h(3) })).toThrow('You have to follow spades');
  expect(() => play(state, { type: 'play', card: s(ACE) })).toThrow("You don't have that card");
  // Without spades anything goes, but even an ace of another suit doesn't win.
  state = playAll(state, s(9), h(ACE), s(7));
  expect(state).toMatchObject({
    turn: 1,
    trick: [],
    lastTrick: { winner: 1 },
    points: [0, 15, 0, 0],
  });
  // Collections goes on until the last card.
  state = playAll(state, h(3), h(4), c(ACE), h(2));
  expect(state).toMatchObject({ points: [0, 15, 15, 0], dealOver: { ready: [] } });
});

test('the king of hearts may be kept, even when its holder cannot follow', () => {
  for (const contracts of ['king', ALL_NEGATIVE] as const) {
    const state = playing(contracts as Contract | Contract[], [
      [s(5), s(2)],
      [KING_OF_HEARTS, c(3)],
      [s(9), s(3)],
      [s(7), s(4)],
    ]);
    const led = playAll(state, s(5));
    expect(game.viewFor(led, 1).playable).toEqual([KING_OF_HEARTS, c(3)]);
    expect(playAll(led, c(3), s(9), s(7))).toMatchObject({ points: [0, 0, 0, 0], dealOver: null });

    const taken = playAll(led, KING_OF_HEARTS, s(9), s(7));
    expect(taken.points).toEqual([0, 0, -75, 0]);
    // It was all this contract was about, but with others the deal goes on.
    expect(taken.dealOver !== null).toBe(contracts === 'king');
  }
});

test('penalties add up when contracts are played together', () => {
  const hands = [[d(5)], [d(QUEEN)], [d(ACE)], [KING_OF_HEARTS]];
  const points = (contracts: Contract | Contract[]) =>
    playAll(playing(contracts, hands), d(5), d(QUEEN), d(ACE), KING_OF_HEARTS).points[2];
  expect(points('queens')).toBe(-25);
  expect(points('diamonds')).toBe(-30);
  expect(points('king')).toBe(-75);
  expect(points(['queens', 'diamonds'])).toBe(-55);
  expect(points(['king', 'queens'])).toBe(-100);
  expect(points(ALL_NEGATIVE)).toBe(-130);
});

test('any of the negative contracts that are left can be played together', () => {
  const sets: Contract[][] = [
    ['king', 'queens'],
    ['king', 'diamonds'],
    ['queens', 'diamonds'],
    ALL_NEGATIVE,
  ];
  for (const contracts of sets) {
    expect(play(start(), announceOf(contracts)).contracts).toEqual(contracts);
    // The order they were picked in doesn't matter.
    expect(play(start(), announceOf([...contracts].reverse())).contracts).toEqual(contracts);
  }
  for (const contracts of [
    ['king', 'trix'],
    ['collections', 'trix'],
    ['queens', 'collections'],
  ]) {
    expect(game.parseMove(announceOf(contracts as Contract[]))).toBeUndefined();
  }

  // After playing the king alone, the other two can still go together.
  const late: State = { ...start(), left: ['queens', 'diamonds', 'trix'] };
  expect(game.viewFor(late, late.owner).choices).toEqual(['queens', 'diamonds', 'trix']);
  expect(play(late, announceOf(['queens', 'diamonds'])).contracts).toHaveLength(2);
  expect(() => play(late, announceOf(['king', 'queens']))).toThrow("can't choose that");
  expect(() => play(late, announceOf('king'))).toThrow("can't choose that");
});

test('a deal of two contracts ends once the cards of both are taken', () => {
  const state = playing(
    ['king', 'queens'],
    [
      [h(2), s(QUEEN), c(5)],
      [KING_OF_HEARTS, s(2), c(6)],
      [h(QUEEN), s(3), c(7)],
      [h(3), s(4), c(8)],
    ],
  );
  const ending = { ...state, penaltyLeft: -125 };
  const first = playAll(ending, h(2), KING_OF_HEARTS, h(QUEEN), h(3));
  expect(first).toMatchObject({ points: [0, -100, 0, 0], dealOver: null });
  const second = playAll(first, s(2), s(3), s(4), s(QUEEN));
  expect(second).toMatchObject({ points: [-25, -100, 0, 0], dealOver: { ready: [] } });
  expect(second.left).toEqual(['diamonds', 'collections', 'trix']);
});

test('in Trix, a jack starts a suit and players who cannot play are passed over', () => {
  let state = playing('trix', [
    [s(JACK), s(9), c(5)],
    [h(JACK), h(QUEEN)],
    [d(2), d(3)],
    [s(QUEEN), s(10), c(2)],
  ]);
  expect(() => play(state, { type: 'play', card: s(9) })).toThrow("doesn't fit on the table");
  state = playAll(state, s(JACK), h(JACK));
  // Seat 2 has nothing that fits.
  expect(state.turn).toBe(3);
  expect(state.news.at(-1)).toMatchObject({ type: 'pass', seat: 2 });
  expect(game.viewFor(state, 3).playable).toEqual([s(QUEEN), s(10)]);
  state = playAll(state, s(10), s(9), h(QUEEN));
  expect(state.columns).toMatchObject({
    spades: { low: 9, high: 11 },
    hearts: { low: 11, high: 12 },
  });
  expect(state).toMatchObject({ finished: [1], points: [0, 200, 0, 0] });
});

test('the last one left in Trix does not have to play on', () => {
  const state = playing('trix', [[s(JACK)], [s(QUEEN)], [s(KING)], [s(ACE), d(2)]]);
  const over = playAll(state, s(JACK), s(QUEEN), s(KING));
  expect(over).toMatchObject({ finished: [0, 1, 2, 3], points: [200, 150, 100, 50] });
  expect(over.dealOver).toEqual({ ready: [] });
  expect(over.left).not.toContain('trix');
});

test('the next deal starts once everyone is ready', () => {
  let state = playAll(
    playing('trix', [[s(JACK)], [s(QUEEN)], [s(KING)], [s(ACE)]]),
    s(JACK),
    s(QUEEN),
    s(KING),
  );
  expect(() => play(state, { type: 'play', card: s(ACE) }, 3)).toThrow('This deal is over');
  for (const seat of [2, 0, 3]) state = play(state, { type: 'ready' }, seat);
  expect(game.active(state)).toEqual([1]);
  expect(() => play(state, { type: 'ready' }, 2)).toThrow("isn't your turn");
  state = play(state, { type: 'ready' }, 1);
  expect(state).toMatchObject({ dealOver: null, contracts: [], owner: 0, turn: 0 });
  expect(state.hands.flat()).toHaveLength(52);
});

test('whole games add up: 390 points for a kingdom and 1560 for a game', () => {
  const dealCounts = new Set<number>();
  for (let seed = 0; seed < 12; seed++) {
    const random = seeded(seed);
    let state = start(seed, { turnSeconds: 30 });
    const owners = [state.owner];
    let repeated = 0;
    for (let i = 0; i < 2000 && !game.winners(state); i++) {
      const countdown = game.countdowns?.(state)[0]?.id;
      const losing = state.left.filter(isNegative).filter(() => random.int(2) === 1);
      if (!state.dealOver && state.contracts.length === 0 && losing.length > 0) {
        state = play(state, announceOf(losing));
      } else state = game.timeUp?.(state, random) as State;
      if (game.countdowns?.(state)[0]?.id === countdown) repeated++;
      if (state.owner !== owners.at(-1)) owners.push(state.owner);
    }
    expect(repeated).toBe(0);
    expect(owners).toEqual([0, 1, 2, 3].map((n) => ((owners[0] as number) + n) % 4));
    for (let kingdom = 0; kingdom < 4; kingdom++) {
      const deals = state.deals.filter((deal) => deal.kingdom === kingdom);
      dealCounts.add(deals.length);
      // Each contract exactly once.
      expect(deals.flatMap(({ contracts }) => contracts).sort()).toEqual([...CONTRACTS].sort());
      expect(sum(deals.flatMap(({ points }) => points))).toBe(390);
    }
    const scores = game.scores?.(state) as number[];
    expect(sum(scores)).toBe(1560);
    expect(game.winners(state)).toContain(scores.indexOf(Math.max(...scores)));
    const stats = game.statsFor?.(state) ?? [];
    const total = (id: string) => sum(stats.map((one) => one[id] ?? 0));
    expect([total('firsts'), total('kings'), total('queens')]).toEqual([4, 4, 16]);
    expect(game.countdowns?.(state)).toEqual([]);
  }
  expect([...dealCounts].sort()).toEqual([3, 4, 5]);
});

test('a tie for the highest total shares the win', () => {
  const deal = { kingdom: 3, owner: 0, contracts: ['trix' as const], points: [100, 200, 200, 50] };
  expect(game.winners({ ...start(), deals: [deal], isOver: true })).toEqual([1, 2]);
});

test('nobody is sent the cards of another player', () => {
  const state = playing('queens', start().hands);
  for (let seat = 0; seat < 4; seat++) {
    const view = game.viewFor(state, seat);
    expect(view.hand).toEqual(state.hands[seat]);
    expect(view.counts).toEqual([13, 13, 13, 13]);
    expect(view).not.toHaveProperty('hands');
    // Nor anything that would do the counting for them.
    expect(view).not.toHaveProperty('penaltyLeft');
  }
});

test("someone watching sees nobody's cards", () => {
  const state = playing('queens', start().hands);
  expect(game.viewFor(state, SPECTATOR)).toMatchObject({ hand: [], playable: [], choices: [] });
  expect(game.viewFor(start(), SPECTATOR).choices).toEqual([]);
});

test('refuses moves that make no sense', () => {
  const bad = [
    null,
    3,
    {},
    { type: 'play' },
    { type: 'play', card: 52 },
    { type: 'play', card: '3' },
  ];
  for (const input of [
    ...bad,
    announceOf('hearts' as Contract),
    announceOf([]),
    announceOf(['king', 'king']),
  ]) {
    expect(game.parseMove(input)).toBeUndefined();
  }
});

test('without the timer, only the break between deals is timed', () => {
  expect(game.countdowns?.(start())).toEqual([]);
  expect(game.countdowns?.({ ...start(), dealOver: { ready: [] } })[0]?.seconds).toBe(30);
  // Choosing a contract gets at least half a minute.
  expect(game.countdowns?.(start(1, { turnSeconds: 15 }))[0]?.seconds).toBe(30);
});

const suits: Suit[] = ['spades', 'hearts', 'clubs', 'diamonds'];
test('every suit has a jack to start with', () => {
  for (const suit of suits) expect(nameOf(cardOf(suit, JACK))).toBe(`jack of ${suit}`);
});

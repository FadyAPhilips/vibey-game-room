import { createRandom, type Options, playMove, type Random, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import type { Cards } from '../src/cards.ts';
import { sheepForBrick as game, type Hand, type Move, type State } from '../src/index.ts';
import { layOut } from '../src/map.ts';

function seeded(seed: number): Random {
  let value = seed * 2654435761;
  return createRandom((max) => {
    value = (Math.imul(value ^ (value >>> 15), 2246822519) + 3266489917) >>> 0;
    return Math.floor((value / 2 ** 32) * max);
  });
}
const start = (players: number, chosen: Options, seed = 1) =>
  game.setup(players, seeded(seed), readOptions(game.options, chosen));
const act = (state: State, seat: number, move: Move, random = seeded(3)) =>
  playMove(game, state, seat, move, random);
const vote = (state: State, seat: number, again: boolean, random?: Random) =>
  act(state, seat, { type: 'vote', again }, random);
const some = (hand: Partial<Hand>): Hand => ({
  wood: 0,
  brick: 0,
  sheep: 0,
  wheat: 0,
  ore: 0,
  ...hand,
});
/** Places everything, and lists who placed. */
function placeAll(from: State) {
  let state = from;
  const seats: number[] = [];
  while (state.phase.name === 'placing') {
    const { turn } = state;
    seats.push(turn);
    const corner = game.viewFor(state, turn).spots.settlement[0] as number;
    state = act(state, turn, { type: 'settlement', corner });
    const edge = game.viewFor(state, turn).spots.road[0] as number;
    state = act(state, turn, { type: 'road', edge });
  }
  return { state, seats };
}

test('more than half can vote for a new map, as often as they want', () => {
  const state = start(4, { mapVote: true, merchant: true });
  expect(game.turn?.(state)).toEqual([0, 1, 2, 3]);
  let voted = vote(vote(state, 2, true), 0, true);
  // Half is not enough.
  expect(voted).toMatchObject({ hexes: state.hexes, phase: { name: 'voting', round: 1 } });
  expect(game.turn?.(voted)).toEqual([1, 3]);
  expect(() => vote(voted, 2, false)).toThrow('already voted');
  expect(() => act(voted, voted.turn, { type: 'roll' })).toThrow();

  voted = vote(voted, 3, true);
  expect(voted.phase).toEqual({ name: 'voting', round: 2, votes: [null, null, null, null] });
  expect(voted.hexes).not.toEqual(state.hexes);
  expect(voted.buildings).toHaveLength(layOut(voted.hexes).corners.length);
  expect(voted.hexes[voted.robber as number]?.terrain).toBe('desert');
  expect(voted.order?.toSorted()).toEqual([0, 1, 2, 3]);
  expect(voted.turn).toBe(voted.order?.[0]);

  // Once a new map can't win any more, the game starts.
  const kept = vote(vote(voted, 1, false), 0, false);
  expect(kept).toMatchObject({ hexes: voted.hexes, phase: { name: 'placing', round: 1 } });
  expect(kept.plan).toBeUndefined();
  // The map can't be changed any more.
  expect(() => vote(kept, 2, true)).toThrow("can't vote now");
});

test('two players must agree on a new map, and nobody has to vote', () => {
  const state = start(2, { mapVote: true, turnSeconds: 60 });
  expect(vote(vote(state, 0, true), 1, false)).toMatchObject({ phase: { name: 'placing' } });
  expect(vote(vote(state, 0, true), 1, true)).toMatchObject({ phase: { name: 'voting' } });
  expect(game.countdowns?.(state)).toEqual([{ id: 'vote-1', seconds: 30 }]);
  const late = game.timeUp?.(vote(state, 1, true), seeded(1)) as State;
  expect(late).toMatchObject({ hexes: state.hexes, phase: { name: 'placing' } });
  expect(start(2, {}).phase.name).toBe('placing');
});

test('after a new player order, everyone places and takes turns in that order', () => {
  const orders = new Set<string>();
  for (let seed = 1; seed <= 20; seed++) {
    let state = start(3, { mapVote: true, turnSeconds: 60 }, seed);
    state = vote(vote(state, 0, true), 1, true, seeded(seed));
    state = vote(vote(state, 0, false), 1, false);
    const order = state.order as number[];
    orders.add(order.join());
    expect(game.countdowns?.(state)[0]?.seconds).toBe(120);
    const placed = placeAll(state);
    expect(placed.seats).toEqual([...order, ...order.toReversed()]);
    state = placed.state;
    const turns: number[] = [];
    for (let i = 0; i < 6; i++) {
      turns.push(state.turn);
      state = act({ ...state, phase: { name: 'building' } }, state.turn, { type: 'end' });
    }
    expect(turns).toEqual([...order, ...order]);
  }
  expect(orders.size).toBeGreaterThan(3);
});

test('each player may move one starting road to another side of its settlement', () => {
  const { state } = placeAll(start(3, { moveRoad: true, turnSeconds: 60, fog: 2 }));
  expect(state).toMatchObject({ turn: 0, phase: { name: 'moving' } });
  expect(game.countdowns?.(state)).toEqual([{ id: 'move-0', seconds: 30 }]);
  const moves = game.viewFor(state, 0).roadMoves;
  expect(moves).toHaveLength(2);
  expect(game.viewFor(state, 1).roadMoves).toEqual([]);

  const [{ from, to }, other] = moves as [(typeof moves)[0], (typeof moves)[0]];
  const wrong = other.to.find((edge) => !to.includes(edge)) as number;
  expect(() => act(state, 0, { type: 'moveRoad', from, to: wrong })).toThrow('another side');
  expect(() => act(state, 0, { type: 'roll' })).toThrow("can't roll");
  const moved = act(state, 0, { type: 'moveRoad', from, to: to[0] as number });
  expect(moved.roads[from]).toBeNull();
  expect(moved.roads[to[0] as number]).toBe(0);
  expect(moved.roads.filter((seat) => seat === 0)).toHaveLength(2);
  // Hexes that were discovered stay clear.
  const clear = (from: State) =>
    game.viewFor(from, 0).hexes.flatMap(({ isHidden }, hex) => (isHidden ? [] : [hex]));
  expect(clear(moved)).toEqual(expect.arrayContaining(clear(state)));

  // Only one each, and nobody has to.
  expect(moved).toMatchObject({ turn: 1, phase: { name: 'moving' } });
  const kept = act(moved, 1, { type: 'keep' });
  expect(kept).toMatchObject({ turn: 2, phase: { name: 'moving' }, roads: moved.roads });
  const late = game.timeUp?.(kept, seeded(1)) as State;
  expect(late).toMatchObject({ turn: 0, phase: { name: 'rolling' }, roads: moved.roads });
});

test('nobody can ask for cards that the other players do not have', () => {
  const state: State = { ...start(3, {}), phase: { name: 'building' } };
  state.hands = [some({ wood: 2, ore: 4 }), some({ brick: 1 }), some({ brick: 1 })];
  const ask = (get: Partial<Hand>) =>
    act(state, 0, { type: 'offer', terms: { give: some({ wood: 1 }), get: some(get) } });
  expect(() => ask({ sheep: 1 })).toThrow('too few');
  expect(() => ask({ ore: 1 })).toThrow('too few');
  expect(() => ask({ brick: 3 })).toThrow('too few');
  // This gives nothing away about who has them.
  expect(ask({ brick: 2 }).offers).toHaveLength(1);
  expect(game.viewFor(state, 0).others).toMatchObject({ brick: 2, ore: 0 });
});

test('king of the hill: a tie shows secret points, and what was shown stays that way', () => {
  const state: State = {
    ...start(2, { kingOfTheHill: true, target: 5 }),
    phase: { name: 'building' },
  };
  const give = (to: State, seat: number, count: number) => {
    const open = to.buildings.flatMap((building, corner) => (building ? [] : [corner]));
    for (const corner of open.slice(0, count)) to.buildings[corner] = { seat, isCity: false };
  };
  state.hands = [some({ wood: 8 }), some({})];
  const cards = state.cards as Cards;
  cards.held = [[{ card: 'point', isNew: false }], [{ card: 'point', isNew: false }]];
  /** Anything that isn't an offer checks who is king. */
  const swap: Move = { type: 'trade', terms: { give: some({ wood: 4 }), get: some({ ore: 1 }) } };
  const seen = (from: State, seat: number) => game.viewFor(from, 1 - seat).players[seat]?.points;

  // Below the target nothing is shown, and neither is it behind someone else.
  give(state, 0, 3);
  expect(seen(act(state, 0, swap), 0)).toBe(3);
  give(state, 0, 1);
  const behind = structuredClone(state);
  give(behind, 1, 6);
  expect(seen(act(behind, 0, swap), 0)).toBe(4);

  const even = structuredClone(state);
  give(even, 1, 5);
  const tied = act(even, 0, swap);
  expect(tied.king ?? null).toBeNull();
  expect(seen(tied, 0)).toBe(5);
  expect(seen(tied, 1)).toBe(5);
  expect(tied.log?.filter(({ type }) => type === 'reveal')).toHaveLength(1);

  // A king who loses the crown to a secret point sees it, and stays revealed.
  give(state, 1, 4);
  const crowned = act(state, 0, swap);
  expect(crowned.king).toBe(0);
  expect(seen(crowned, 1)).toBe(4);
  let next = act(crowned, 0, { type: 'end' });
  next = act({ ...next, phase: { name: 'building' } }, 1, { type: 'end' });
  expect(next).toMatchObject({ king: null, turn: 0 });
  expect(game.winners(next)).toBeNull();
  expect([seen(next, 0), seen(next, 1)]).toEqual([5, 5]);
  // Points bought later are a secret again.
  next.cards?.held[1]?.push({ card: 'point', isNew: true });
  expect(seen(next, 1)).toBe(5);
});

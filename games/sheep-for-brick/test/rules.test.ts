import { createRandom, playMove, type Random } from '@vibey/engine';
import { expect, test } from 'vitest';
import { sheepForBrick as game, type Hand, type Move, type State } from '../src/index.ts';
import { createRegularMap, layOut, RESOURCES } from '../src/map.ts';

/** Repeatable randomness, so a failure can be reproduced. */
function seeded(seed: number): Random {
  let value = seed * 2654435761;
  return createRandom((max) => {
    value = (Math.imul(value ^ (value >>> 15), 2246822519) + 3266489917) >>> 0;
    return Math.floor((value / 2 ** 32) * max);
  });
}
/** Dice that always show these two numbers. */
const dice = (...shown: [number, number]) => {
  const left = [...shown];
  return createRandom(() => (left.shift() as number) - 1);
};

const start = (players = 2, seed = 1) => game.setup(players, seeded(seed));
const play = (state: State, move: Move, random = seeded(1)) =>
  playMove(game, state, state.turn, move, random);
const spots = (state: State) => game.viewFor(state, state.turn).spots;
const cards = (hand: Hand) => RESOURCES.reduce((sum, r) => sum + hand[r], 0);

function placeOne(state: State, pick = 0) {
  const settled = play(state, {
    type: 'settlement',
    corner: spots(state).settlement[pick] as number,
  });
  return play(settled, { type: 'road', edge: spots(settled).road[0] as number });
}
function placeAll(players = 2, seed = 1) {
  let state = start(players, seed);
  while (state.phase.name === 'placing') state = placeOne(state);
  return state;
}
/** An empty board in the building part of seat 0's turn, with plenty of cards for both players. */
function sandbox(): State {
  const state = start();
  const hand = () => ({ wood: 5, brick: 5, sheep: 5, wheat: 5, ore: 5 });
  return { ...state, phase: { name: 'building' }, hands: [hand(), hand()] };
}

test('every shuffled map has the right pieces, and no 6 or 8 beside another', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { hexes, ports } = createRegularMap(seeded(seed));
    const { corners, edges } = layOut(hexes);
    expect([hexes.length, corners.length, edges.length]).toEqual([19, 54, 72]);
    const count = (terrain: string) => hexes.filter((hex) => hex.terrain === terrain).length;
    expect(['wood', 'sheep', 'wheat', 'brick', 'ore', 'desert'].map(count)).toEqual([
      4, 4, 4, 3, 3, 1,
    ]);
    expect(hexes.every((hex) => (hex.token === null) === (hex.terrain === 'desert'))).toBe(true);
    expect(hexes.flatMap((hex) => hex.token ?? []).sort((a, b) => a - b)).toEqual([
      2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12,
    ]);
    const isRed = (hex: number) => [6, 8].includes(hexes[hex]?.token ?? 0);
    expect(edges.some((edge) => edge.hexes.length === 2 && edge.hexes.every(isRed))).toBe(false);

    expect(ports).toHaveLength(9);
    const portCorners = ports.flatMap(({ edge }) => edges[edge]?.ends ?? []);
    expect(new Set(portCorners).size).toBe(18);
    expect(ports.every(({ edge }) => edges[edge]?.hexes.length === 1)).toBe(true);
  }
});

test('players place in order, then in reverse, and the second settlement pays out', () => {
  let state = start(3);
  const order: number[] = [];
  while (state.phase.name === 'placing') {
    order.push(state.turn);
    if (order.length === 4) expect(state.hands.map(cards)).toEqual([0, 0, 0]);
    state = placeOne(state);
  }
  expect(order).toEqual([0, 1, 2, 2, 1, 0]);
  expect(state).toMatchObject({ turn: 0, phase: { name: 'rolling' } });
  expect(state.hands.every((hand) => cards(hand) >= 1 && cards(hand) <= 3)).toBe(true);
});

test('settlements keep two edges apart, and the starting road touches the new settlement', () => {
  const { corners, edges } = layOut(start().hexes);
  const settled = play(start(), { type: 'settlement', corner: 0 });
  expect(spots(settled)).toEqual({ road: corners[0]?.edges, settlement: [], city: [] });
  const far = edges.findIndex((edge) => !edge.ends.includes(0));
  expect(() => play(settled, { type: 'road', edge: far })).toThrow("can't build a road there");

  const next = play(settled, { type: 'road', edge: corners[0]?.edges[0] as number });
  const beside = corners[0]?.edges.flatMap((edge) => edges[edge]?.ends ?? []) as number[];
  for (const corner of beside) {
    expect(() => play(next, { type: 'settlement', corner })).toThrow("can't build a settlement");
  }
});

test('a roll pays settlements 1 and cities 2, but not where the robber is', () => {
  const state = sandbox();
  state.phase = { name: 'rolling' };
  const hex = state.hexes.findIndex(({ token }) => token === 6);
  const { terrain } = state.hexes[hex] as { terrain: keyof Hand };
  // Opposite corners of the same hex.
  const around = layOut(state.hexes).corners.flatMap((c, i) => (c.hexes.includes(hex) ? [i] : []));
  state.buildings[around[0] as number] = { seat: 0, isCity: false };
  state.buildings[around[3] as number] = { seat: 1, isCity: true };
  const before = state.hands.map((hand) => hand[terrain]) as [number, number];

  const paid = play(state, { type: 'roll' }, dice(2, 4));
  expect(paid.hands[0]?.[terrain]).toBe(before[0] + 1);
  expect(paid.hands[1]?.[terrain]).toBe(before[1] + 2);
  expect(paid.roll).toMatchObject({ dice: [2, 4], gains: [{ [terrain]: 1 }, { [terrain]: 2 }] });

  const robbed = play({ ...state, robber: hex }, { type: 'roll' }, dice(2, 4));
  expect(robbed.hands[0]?.[terrain]).toBe(before[0]);

  // Three are owed but two are left, so nobody is paid. A single player would take the two.
  const short = play(
    { ...state, bank: { ...state.bank, [terrain]: 2 } },
    { type: 'roll' },
    dice(2, 4),
  );
  expect(short.hands.map((hand) => hand[terrain])).toEqual(before);
  state.buildings[around[0] as number] = null;
  const alone = play(
    { ...state, bank: { ...state.bank, [terrain]: 1 } },
    { type: 'roll' },
    dice(2, 4),
  );
  expect(alone.hands[1]?.[terrain]).toBe(before[1] + 1);
  expect(alone.bank[terrain]).toBe(0);
});

test("building costs cards, follows your roads, and stops at an opponent's settlement", () => {
  const state = sandbox();
  const { corners, edges } = layOut(state.hexes);
  // A line of corners inland: a - b - c - d.
  const line = [corners.findIndex((corner) => corner.hexes.length === 3)];
  const path: number[] = [];
  while (line.length < 4) {
    const here = line.at(-1) as number;
    const edge = corners[here]?.edges.find(
      (e) => !edges[e]?.ends.some((end) => end !== here && line.includes(end)),
    );
    path.push(edge as number);
    line.push(edges[edge as number]?.ends.find((end) => end !== here) as number);
  }
  const [a, , c] = line as [number, number, number];
  state.buildings[a] = { seat: 0, isCity: false };

  expect(() => play(state, { type: 'road', edge: path[1] as number })).toThrow();
  let built = play(state, { type: 'road', edge: path[0] as number });
  built = play(built, { type: 'road', edge: path[1] as number });
  expect(built.hands[0]).toEqual({ wood: 3, brick: 3, sheep: 5, wheat: 5, ore: 5 });

  const blocked = structuredClone(built);
  blocked.buildings[c] = { seat: 1, isCity: false };
  expect(() => play(blocked, { type: 'road', edge: path[2] as number })).toThrow();

  built = play(built, { type: 'settlement', corner: c });
  built = play(built, { type: 'city', corner: c });
  expect(built.hands[0]).toEqual({ wood: 2, brick: 2, sheep: 4, wheat: 2, ore: 2 });
  expect(built.buildings[c]).toEqual({ seat: 0, isCity: true });
  expect(() => play(built, { type: 'city', corner: a })).toThrow();
  expect(game.viewFor(built, 0).players[0]?.points).toBe(3);
});

test('the bank trades 4 for 1, or better with a building on a port', () => {
  const state = sandbox();
  const { edges } = layOut(state.hexes);
  const settleAt = (resource: string | null) => {
    const port = state.ports.find((p) => p.resource === resource);
    state.buildings[edges[port?.edge ?? -1]?.ends[1] as number] = { seat: 0, isCity: false };
  };
  const trade = (from: State, give: string, get: string) =>
    play(from, { type: 'trade', give, get } as Move).hands[0];

  expect(trade(state, 'ore', 'wood')).toMatchObject({ ore: 1, wood: 6 });
  settleAt(null);
  expect(trade(state, 'ore', 'wood')).toMatchObject({ ore: 2, wood: 6 });
  settleAt('ore');
  expect(trade(state, 'ore', 'wood')).toMatchObject({ ore: 3, wood: 6 });
  expect(game.viewFor(state, 0).rates).toMatchObject({ ore: 2, sheep: 3 });
  expect(game.viewFor(state, 1).rates).toMatchObject({ ore: 4, sheep: 4 });

  expect(() => trade(state, 'ore', 'ore')).toThrow('two different');
  expect(() => trade(state, 'gold', 'ore')).toThrow("isn't a valid move");
  expect(() => trade({ ...state, bank: { ...state.bank, wood: 0 } }, 'ore', 'wood')).toThrow(
    'no wood',
  );
  expect(() => trade({ ...state, phase: { name: 'rolling' } }, 'ore', 'wood')).toThrow(
    "can't trade",
  );
  state.hands[0] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 1 };
  expect(() => trade(state, 'ore', 'wood')).toThrow('You need 2 ore');
});

const some = (cards: Partial<Hand>): Hand => ({
  wood: 0,
  brick: 0,
  sheep: 0,
  wheat: 0,
  ore: 0,
  ...cards,
});
const act = (state: State, seat: number, move: unknown) =>
  playMove(game, state, seat, move, seeded(1));
const reply = (state: State, seat: number, answer: unknown) =>
  act(state, seat, { type: 'reply', offer: state.offer?.id, reply: answer });
/** Seat 0 offers 2 sheep for 1 brick. Everyone starts with 5 of each card. */
function offered(playerCount: number) {
  const state = sandbox();
  state.hands = Array.from({ length: playerCount }, () => structuredClone(state.hands[0] as Hand));
  return act(state, 0, {
    type: 'offer',
    terms: { give: some({ sheep: 2 }), get: some({ brick: 1 }) },
  });
}

test('with two players, accepting an offer completes the trade', () => {
  const state = offered(2);
  expect(game.active(state)).toEqual([0, 1]);
  const traded = reply(state, 1, { type: 'accept' });
  expect(traded.hands[0]).toMatchObject({ sheep: 3, brick: 6 });
  expect(traded.hands[1]).toMatchObject({ sheep: 7, brick: 4 });
  expect(traded).toMatchObject({ offer: null, lastTrade: { seats: [0, 1] } });
  expect(game.active(traded)).toEqual([0]);
});

test('with more players, the one whose turn it is chooses among the answers', () => {
  let state = offered(4);
  state = reply(state, 1, { type: 'accept' });
  state = reply(state, 2, { type: 'decline' });
  expect(game.active(state)).toEqual([0, 3]);
  const terms = { give: some({ sheep: 1 }), get: some({ brick: 1 }) };
  state = reply(state, 3, { type: 'counter', terms });
  expect(state.hands[0]).toMatchObject({ sheep: 5, brick: 5 });

  const deal = (seat: number) => act(state, 0, { type: 'deal', offer: state.offer?.id, seat });
  expect(() => deal(2)).toThrow("hasn't agreed");
  expect(deal(1).hands.map((hand) => hand.sheep)).toEqual([3, 7, 5, 5]);
  expect(deal(3).hands.map((hand) => hand.sheep)).toEqual([4, 5, 5, 6]);
});

test('others can only answer the open offer, once', () => {
  const state = offered(3);
  for (const move of [
    { type: 'end' },
    { type: 'trade', give: 'ore', get: 'wood' },
    { type: 'cancel', offer: state.offer?.id },
  ]) {
    expect(() => act(state, 1, move)).toThrow("It isn't your turn.");
  }
  expect(() => reply(state, 0, { type: 'accept' })).toThrow("can't answer your own");
  const answered = reply(state, 1, { type: 'decline' });
  expect(() => reply(answered, 1, { type: 'accept' })).toThrow("It isn't your turn.");

  // An answer to an earlier offer must not count for the next one.
  const terms = { give: some({ ore: 1 }), get: some({ wood: 5 }) };
  const next = playMove(game, state, 0, { type: 'offer', terms }, seeded(2));
  const late = { type: 'reply', offer: state.offer?.id, reply: { type: 'accept' } };
  expect(() => act(next, 1, late)).toThrow('no longer open');
  // Carrying on with the turn withdraws the offer.
  expect(act(state, 0, { type: 'end' }).offer).toBeNull();
});

test('trades need real cards, given by both sides', () => {
  const state = offered(2);
  const offer = (give: unknown, get: unknown) =>
    act(state, 0, { type: 'offer', terms: { give, get } });
  expect(() => offer(some({ sheep: 6 }), some({ brick: 1 }))).toThrow("doesn't have those cards");
  expect(() => offer(some({ sheep: 1 }), some({}))).toThrow('Both sides must give');
  expect(() => offer(some({ sheep: 2 }), some({ sheep: 1 }))).toThrow('Both sides must give');
  for (const bad of [null, {}, some({ sheep: -1 }), some({ sheep: 0.5 })]) {
    expect(() => offer(bad, some({ brick: 1 }))).toThrow("isn't a valid move");
  }
  state.hands[1] = some({ wood: 1 });
  expect(() => reply(state, 1, { type: 'accept' })).toThrow("You don't have those cards.");
  const terms = { give: some({ sheep: 1 }), get: some({ wood: 2 }) };
  expect(() => reply(state, 1, { type: 'counter', terms })).toThrow("You don't have those cards.");
  expect(() => act({ ...state, phase: { name: 'rolling' } }, 0, { type: 'offer', terms })).toThrow(
    "can't trade now",
  );
});

test('a match saved before player trading existed carries on', () => {
  const { offer: _, lastTrade: __, ...saved } = placeAll();
  expect(game.active(saved)).toEqual([0]);
  const rolled = play(saved, { type: 'roll' });
  expect(game.viewFor(rolled, 1).hand).toEqual(rolled.hands[1]);
  expect(play(rolled, { type: 'end' }).turn).toBe(1);
});

test('a turn is roll, then build, then end', () => {
  const state = placeAll();
  expect(() => play(state, { type: 'end' })).toThrow("can't end your turn yet");
  expect(Object.values(spots(state)).flat()).toEqual([]);
  const rolled = play(state, { type: 'roll' });
  expect(() => play(rolled, { type: 'roll' })).toThrow("can't roll now");
  expect(play(rolled, { type: 'end' })).toMatchObject({ turn: 1, phase: { name: 'rolling' } });
  for (const input of [
    null,
    {},
    { type: 'road' },
    { type: 'city', corner: 'x' },
    { type: 'win' },
  ]) {
    expect(() => playMove(game, state, 0, input, seeded(1))).toThrow("That isn't a valid move.");
  }
  for (const corner of [-1, 0.5, 999, Number.NaN]) {
    expect(() => play(start(), { type: 'settlement', corner })).toThrow("can't build");
  }
});

test('players see their own cards, but only how many the others hold', () => {
  const state = sandbox();
  state.hands[1] = { wood: 7, brick: 0, sheep: 0, wheat: 0, ore: 0 };
  const view = game.viewFor(state, 0);
  expect(view).not.toHaveProperty('hands');
  expect(view.hand).toEqual(state.hands[0]);
  expect(view.players[1]?.cards).toBe(7);
});

/** Offers a random card for another. Whoever can pay accepts. */
function tryTrade(state: State, random: Random) {
  const [give, get] = random.shuffle(RESOURCES) as [keyof Hand, keyof Hand];
  if (!state.hands[state.turn]?.[give]) return state;
  let next = play(
    state,
    { type: 'offer', terms: { give: some({ [give]: 1 }), get: some({ [get]: 1 }) } },
    random,
  );
  const other = state.hands.findIndex((hand, seat) => seat !== state.turn && hand[get] > 0);
  if (other < 0) return next;
  next = reply(next, other, { type: 'accept' });
  return next.offer
    ? play(next, { type: 'deal', offer: next.offer.id, seat: other }, random)
    : next;
}

test('whole games keep to the rules all the way to a win', () => {
  let finished = 0;
  for (let seed = 0; seed < 12; seed++) {
    const random = seeded(seed);
    let state = start(2 + (seed % 3), seed);
    for (let turn = 0; turn < 1500 && !game.winners(state); turn++) {
      if (state.phase.name === 'building' && random.int(4) === 0) state = tryTrade(state, random);
      const at = spots(state);
      const choices: Move[] = [
        ...at.city.map((corner): Move => ({ type: 'city', corner })),
        ...at.settlement.map((corner): Move => ({ type: 'settlement', corner })),
      ];
      // Roads only now and then, so there are cards left for settlements.
      if (choices.length === 0 && (state.phase.name === 'placing' || random.int(3) === 0)) {
        choices.push(...at.road.map((edge): Move => ({ type: 'road', edge })));
      }
      if (choices.length === 0 && state.phase.name === 'building') {
        const { hand, rates } = game.viewFor(state, state.turn);
        const give = RESOURCES.find((r) => hand[r] >= rates[r] + 1);
        const get = RESOURCES.find((r) => hand[r] === 0 && state.bank[r] > 0);
        if (give && get) choices.push({ type: 'trade', give, get });
      }
      if (choices.length === 0) {
        choices.push({ type: state.phase.name === 'rolling' ? 'roll' : 'end' });
      }
      // Saving and loading between moves must not lose anything.
      state = JSON.parse(
        JSON.stringify(play(state, choices[random.int(choices.length)] as Move, random)),
      );
      for (const resource of RESOURCES) {
        const held = state.hands.map((hand) => hand[resource]);
        expect(Math.min(state.bank[resource], ...held)).toBeGreaterThanOrEqual(0);
        expect(held.reduce((sum, count) => sum + count, state.bank[resource])).toBe(19);
      }
      const { players } = game.viewFor(state, 0);
      expect(players.every(({ left }) => Object.values(left).every((n) => n >= 0))).toBe(true);
    }
    if (game.winners(state)) finished++;
  }
  // The rest stall because these players hoard cards until the bank is empty. Discarding on a 7,
  // which comes with the robber, prevents that.
  expect(finished).toBeGreaterThanOrEqual(8);
});

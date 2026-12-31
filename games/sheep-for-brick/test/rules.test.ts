import {
  createRandom,
  type Options,
  playerLimits,
  playMove,
  type Random,
  readOptions,
  SPECTATOR,
} from '@vibey/engine';
import { expect, test } from 'vitest';
import { roadLengthOf, updateLongestRoad } from '../src/awards.ts';
import { type Card, type Cards, canPlayCard } from '../src/cards.ts';
import { CANVAS, CUSTOM_MAPS, type CustomMap, mapFrom, NUMBERS, placeOf } from '../src/custom.ts';
import { sheepForBrick as game, type Hand, type Move, type State } from '../src/index.ts';
import { addToLog } from '../src/log.ts';
import {
  coastOf,
  createMap,
  type Hex,
  isSamePlace,
  type LandHex,
  type Layout,
  layOut,
  portsThatFit,
  RESOURCES,
} from '../src/map.ts';
import { MAPS, type MapPlan } from '../src/maps.ts';
import { choiceFor } from '../src/merchant.ts';
import { statsFor } from '../src/stats.ts';
import { randomCards } from '../src/timer.ts';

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

/** These two numbers first, and then repeatable randomness. */
const seededDice = (...shown: [number, number]) => {
  const left = [...shown];
  const rest = seeded(1);
  return createRandom((max) => (left.length > 0 ? (left.shift() as number) - 1 : rest.int(max)));
};

const start = (players = 2, seed = 1, chosen: Options = {}) =>
  game.setup(players, seeded(seed), readOptions(game.options, chosen));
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
function placeAt(state: State, corner: number) {
  const settled = play(state, { type: 'settlement', corner });
  return play(settled, { type: 'road', edge: spots(settled).road[0] as number });
}
/** The edges around the lake, which are the coast that no walk along the outside reaches. */
function lakeEdges(hexes: Hex[]) {
  const { corners, edges } = layOut(hexes);
  const coast = edges.flatMap(({ hexes: beside }, edge) => (beside.length === 1 ? [edge] : []));
  // The first hex is at the top, so its first coastal edge is on the outside.
  const outside = [coast[0] as number];
  for (const edge of outside) {
    const beside = edges[edge]?.ends.flatMap((end) => corners[end]?.edges ?? []) ?? [];
    outside.push(...beside.filter((other) => coast.includes(other) && !outside.includes(other)));
  }
  return coast.filter((edge) => !outside.includes(edge));
}
function placeAll(players = 2, seed = 1) {
  let state = start(players, seed);
  while (state.phase.name === 'placing') state = placeOne(state);
  return state;
}
/** An empty board in the building part of seat 0's turn, with plenty of cards for both players. */
function sandbox(chosen: Options = {}): State {
  const state = start(2, 1, chosen);
  const hand = () => ({ wood: 5, brick: 5, sheep: 5, wheat: 5, ore: 5 });
  return { ...state, phase: { name: 'building' }, hands: [hand(), hand()] };
}

test('every shuffled map has the right pieces, and no 6 or 8 beside another', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { hexes, ports } = createMap(MAPS[0], seeded(seed));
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

test('the expanded map has its own pieces, cards and player limits', () => {
  for (let seed = 0; seed < 300; seed++) {
    const { hexes, ports } = createMap(MAPS[1] as MapPlan, seeded(seed));
    const { corners, edges } = layOut(hexes);
    expect([hexes.length, corners.length, edges.length]).toEqual([30, 80, 109]);
    const count = (terrain: string) => hexes.filter((hex) => hex.terrain === terrain).length;
    expect(['wood', 'sheep', 'wheat', 'brick', 'ore', 'desert'].map(count)).toEqual([
      6, 6, 6, 5, 5, 2,
    ]);
    expect(hexes.every((hex) => (hex.token === null) === (hex.terrain === 'desert'))).toBe(true);
    const isRed = (hex: number) => [6, 8].includes(hexes[hex]?.token ?? 0);
    expect(edges.some((edge) => edge.hexes.length === 2 && edge.hexes.every(isRed))).toBe(false);
    expect(ports).toHaveLength(11);
    const portCorners = ports.flatMap(({ edge }) => edges[edge]?.ends ?? []);
    expect(new Set(portCorners).size).toBe(22);
    expect(ports.every(({ edge }) => edges[edge]?.hexes.length === 1)).toBe(true);
  }
  const state = start(6, 1, { map: 1 });
  expect(state.hexes[state.robber ?? -1]?.terrain).toBe('desert');
  expect([state.bank.ore, state.cards?.deck.length]).toEqual([24, 34]);
  const limits = [0, 1].map((map) => playerLimits(game, readOptions(game.options, { map })));
  expect(limits).toEqual([
    { min: 2, max: 4 },
    { min: 5, max: 6 },
  ]);
});

test('maps can have lakes and islands', () => {
  /** How many separate pieces of land there are. */
  const islandsIn = ({ corners, edges }: Layout) => {
    const seen = new Set<number>();
    let count = 0;
    for (const start of corners.keys()) {
      if (seen.has(start)) continue;
      count++;
      const todo = [start];
      for (let at = todo.pop(); at !== undefined; at = todo.pop()) {
        seen.add(at);
        const ends = corners[at]?.edges.flatMap((edge) => edges[edge]?.ends ?? []) ?? [];
        todo.push(...ends.filter((end) => !seen.has(end)));
      }
    }
    return count;
  };
  for (const [index, plan] of MAPS.entries()) {
    const total = Object.values(plan.terrains).reduce((sum, count) => sum + count, 0);
    for (let seed = 0; seed < 100; seed++) {
      const { hexes, ports } = createMap(plan, seeded(seed));
      const layout = layOut(hexes);
      expect(hexes).toHaveLength(total);
      expect(plan.tokens).toHaveLength(total - plan.terrains.desert);
      expect(hexes.every(({ q, r }) => Number.isInteger(q) && Number.isInteger(r))).toBe(true);
      expect(islandsIn(layout)).toBe(plan.name === 'Islands' ? 3 : 1);
      const isRed = (hex: number) => [6, 8].includes(hexes[hex]?.token ?? 0);
      const pairs = layout.edges.filter((edge) => edge.hexes.length === 2);
      expect(pairs.some((edge) => edge.hexes.every(isRed))).toBe(false);

      // Every port has its own corners, on the open sea.
      expect(ports).toHaveLength(plan.ports.length);
      const ends = ports.flatMap(({ edge }) => layout.edges[edge]?.ends ?? []);
      expect(new Set(ends).size).toBe(2 * ports.length);
      const lake = plan.name === 'Lake' ? lakeEdges(hexes) : [];
      expect(ports.some(({ edge }) => lake.includes(edge))).toBe(false);
    }
    expect(start(plan.players.min, 1, { map: index }).hexes).toHaveLength(total);
  }
});

/**
 * A custom map with this chance out of 10 of land in every place, as the room would hold it. Each
 * resource, number and port has the second chance of being fixed.
 */
function drawn(random: Random, land: number, min: number, max: number, fixed = 0) {
  const isFixed = () => random.int(10) < fixed;
  const pick = <T>(items: readonly T[]) => items[random.int(items.length)] as T;
  const hexes = Array.from({ length: CANVAS.columns * CANVAS.rows }, (_, i) =>
    placeOf(i % CANVAS.columns, Math.floor(i / CANVAS.columns)),
  ).flatMap((place): LandHex[] => {
    if (random.int(10) >= land) return [];
    if (random.int(12) === 0) return [{ ...place, terrain: 'desert' }];
    const terrain = isFixed() ? pick(RESOURCES) : 'any';
    return [isFixed() ? { ...place, terrain, token: pick(NUMBERS) } : { ...place, terrain }];
  });
  const wanted = coastOf(hexes, layOut(hexes))
    .filter(isFixed)
    .map(({ q, r, side }) => ({ q, r, side, resource: pick([null, ...RESOURCES]) }));
  const ports = portsThatFit(wanted, hexes).map(({ q, r, side, resource }) => {
    return { q, r, side, resource };
  });
  const data = CUSTOM_MAPS.parse({ players: { min, max }, hexes, ports }) as CustomMap;
  return { id: 'a', name: 'Mine', savedAt: 'now', data };
}

test('any map that passes the checks can be set up and started', () => {
  let playable = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const random = seeded(seed);
    const players = 2 + random.int(7);
    const map = drawn(random, 1 + random.int(10), players, players);
    if (CUSTOM_MAPS.problems(map.data).length > 0) continue;
    playable++;
    let state = start(players, seed, { map });
    expect(state.hexes).toHaveLength(map.data.hexes.length);
    for (const [i, { terrain, token }] of state.hexes.entries()) {
      expect(terrain === 'desert').toBe(map.data.hexes[i]?.terrain === 'desert');
      expect(token === null).toBe(terrain === 'desert');
    }
    expect(new Set(state.hexes.map(({ terrain }) => terrain)).size).toBeGreaterThanOrEqual(5);
    expect(state.robber === null).toBe(state.hexes.every(({ terrain }) => terrain !== 'desert'));
    const { edges } = layOut(state.hexes);
    const isRed = (hex: number) => [6, 8].includes(state.hexes[hex]?.token ?? 0);
    expect(edges.some((edge) => edge.hexes.length === 2 && edge.hexes.every(isRed))).toBe(false);
    // Everyone finds a place for both settlements, however badly the others choose.
    for (let i = 0; i < 2 * players; i++) {
      state = placeOne(state, random.int(spots(state).settlement.length));
    }
    expect(state.phase.name).toBe('rolling');
  }
  expect(playable).toBeGreaterThan(80);
}, 20_000);

test('whatever the maker fixed stays in place, and the rest is shuffled', () => {
  let playable = 0;
  for (let seed = 1; seed <= 150; seed++) {
    const random = seeded(seed);
    const map = drawn(random, 3 + random.int(8), 2, 3, 1 + random.int(5));
    const { hexes: land, ports: fixed = [] } = map.data;
    if (CUSTOM_MAPS.problems(map.data).length > 0) continue;
    playable++;
    const { hexes, ports } = start(2, seed, { map });
    for (const [i, { terrain, token }] of land.entries()) {
      if (terrain !== 'any') expect(hexes[i]?.terrain).toBe(terrain);
      if (token !== undefined) expect(hexes[i]?.token).toBe(token);
      expect(hexes[i]?.token === null).toBe(terrain === 'desert');
    }
    for (const resource of RESOURCES) {
      expect(hexes.some(({ terrain }) => terrain === resource)).toBe(true);
    }

    const layout = layOut(hexes);
    const coast = coastOf(hexes, layout);
    for (const port of fixed) {
      const edge = coast.find((place) => isSamePlace(place, port))?.edge;
      expect(ports).toContainEqual({ edge, resource: port.resource });
    }
    const ends = ports.flatMap(({ edge }) => layout.edges[edge]?.ends ?? []);
    expect(new Set(ends).size).toBe(2 * ports.length);
    const only = { ...map, data: { ...map.data, morePorts: false } };
    expect(start(2, seed, { map: only }).ports).toHaveLength(fixed.length);
  }
  expect(playable).toBeGreaterThan(100);
}, 20_000);

test('fixed pieces count towards what a map usually has', () => {
  const { blank } = CUSTOM_MAPS;
  const planWith = (data: Partial<CustomMap>) =>
    mapFrom({ map: { id: 'a', name: 'Mine', savedAt: 'now', data: { ...blank, ...data } } });
  const usual = planWith({});
  const change = (change: Partial<LandHex>, count: number) =>
    blank.hexes.map((hex, i) => (i < count ? { ...hex, ...change } : hex));

  // With 6 of the 19 hexes ore already, the other 13 are shared by the other resources.
  const { terrains } = planWith({ hexes: change({ terrain: 'ore' }, 6) });
  expect(terrains).toEqual({ wood: 4, sheep: 3, wheat: 3, brick: 3, ore: 0, desert: 0 });

  // A fixed 6 leaves one fewer to shuffle, and never has a shuffled 6 or 8 beside it.
  const middle = 9;
  const hexes = blank.hexes.map((hex, i) => (i === middle ? { ...hex, token: 6 } : hex));
  const plan = planWith({ hexes });
  const sixes = (tokens: number[]) => tokens.filter((token) => token === 6).length;
  expect([sixes(usual.tokens), sixes(plan.tokens)]).toEqual([2, 1]);
  expect(plan.tokens).toHaveLength(18);
  for (let seed = 0; seed < 100; seed++) {
    const map = createMap(plan, seeded(seed));
    const isRed = (hex: number) => [6, 8].includes(map.hexes[hex]?.token ?? 0);
    const pairs = layOut(map.hexes).edges.filter((edge) => edge.hexes.length === 2);
    expect(pairs.some((edge) => edge.hexes.every(isRed))).toBe(false);
  }

  const [place] = coastOf(blank.hexes, layOut(blank.hexes));
  const { q, r, side } = place as NonNullable<typeof place>;
  const withPort = planWith({ ports: [{ q, r, side, resource: 'wood' }] });
  expect(withPort.ports).toHaveLength(usual.ports.length - 1);
  expect(withPort.ports).not.toContain('wood');
  expect(createMap(withPort, seeded(1)).ports).toHaveLength(usual.ports.length);
});

test('a custom map gets the same pieces and cards as a built-in map of its size', () => {
  const mapOf = (index: number) => {
    const { land, players } = MAPS[index] as MapPlan;
    const desert = index + 1;
    const hexes = land.map((hex, i) => (i < desert ? { ...hex, terrain: 'desert' as const } : hex));
    return mapFrom({ map: { id: 'a', name: 'Mine', savedAt: 'now', data: { players, hexes } } });
  };
  for (const index of [0, 1]) {
    const { terrains, tokens, ports, cardsPerResource, deck } = MAPS[index] as MapPlan;
    const made = mapOf(index);
    expect(made).toMatchObject({ terrains: { ...terrains, desert: 0 }, cardsPerResource, deck });
    expect(made.tokens.toSorted()).toEqual(tokens.toSorted());
    expect(made.ports.toSorted()).toEqual(ports.toSorted());
  }
});

test('custom maps are checked before they are saved or played', () => {
  const { blank, parse, problems } = CUSTOM_MAPS;
  expect(parse(JSON.parse(JSON.stringify(blank)))).toEqual(blank);
  expect(problems(blank)).toEqual([]);
  const [first, ...others] = blank.hexes;
  const inland = { q: blank.hexes[9]?.q, r: blank.hexes[9]?.r };
  // The first hex is in the top left corner, so there is sea to its left.
  const port = { q: first?.q, r: first?.r, side: 3, resource: 'ore' };
  expect(parse({ ...blank, ports: [port] })?.ports).toEqual([port]);
  // The first saved maps have no ports.
  expect(parse({ players: blank.players, hexes: blank.hexes })).toEqual(blank);
  const { players } = blank;
  for (const bad of [
    null,
    { ...blank, players: { min: 1, max: 4 } },
    { ...blank, players: { min: 4, max: 3 } },
    { ...blank, players: { min: 2, max: 9 } },
    { players, hexes: [first, first] },
    { players, hexes: [{ q: -1, r: 0, terrain: 'any' }] },
    { players, hexes: [{ q: 0, r: 9, terrain: 'any' }] },
    { players, hexes: [{ q: 0.5, r: 0, terrain: 'any' }] },
    { players, hexes: [{ ...first, terrain: 'lava' }] },
    { players, hexes: [{ ...first, token: 7 }] },
    { players, hexes: [{ ...first, terrain: 'desert', token: 5 }] },
    { ...blank, ports: [{ ...inland, side: 0, resource: null }] },
    { ...blank, ports: [{ ...port, resource: 'gold' }] },
    { ...blank, ports: [{ ...port, side: 6 }] },
    { ...blank, ports: [port, port] },
    { players, hexes: [], ports: [port] },
  ]) {
    expect(parse(bad)).toBeUndefined();
  }
  expect(problems({ players, hexes: [] })).toHaveLength(2);
  expect(problems({ ...blank, players: { min: 2, max: 8 } })[0]).toContain('room for 8 players');
  expect(
    problems({ players, hexes: others.map((hex) => ({ ...hex, terrain: 'desert' })) }),
  ).toEqual(['Add at least 5 land hexes, so that every resource appears.']);
  const wooden = (count: number) => ({
    ...blank,
    hexes: blank.hexes.map((hex, i) => (i < count ? { ...hex, terrain: 'wood' as const } : hex)),
  });
  expect(problems(wooden(15))).toEqual([]);
  expect(problems(wooden(16))[0]).toContain('brick, sheep, wheat, ore');
});

test('fog hides hexes from everyone until someone builds beside them', () => {
  for (const fog of [1, 2]) {
    let state = start(3, 4, { fog });
    const viewOf = (seat: number) => game.viewFor(state, seat);
    const deserts = state.hexes.filter(({ terrain }) => terrain === 'desert').length;
    const hidden = () => viewOf(0).hexes.flatMap((hex, i) => (hex.isHidden ? [i] : []));
    expect(hidden()).toHaveLength(fog === 2 ? 19 : 19 - deserts);
    // In full fog, the robber would give away the desert.
    expect(state.robber === null).toBe(fog === 2);

    for (let seed = 0; seed < 60; seed++) {
      const { corners, edges } = layOut(state.hexes);
      const isNear = (hex: number) =>
        corners.some(
          (corner, i) =>
            corner.hexes.includes(hex) &&
            (state.buildings[i] || corner.edges.some((edge) => state.roads[edge] !== null)),
        );
      const shown = viewOf(1).hexes;
      for (const [i, hex] of state.hexes.entries()) {
        if (isNear(i)) expect(shown[i]).toEqual(hex);
        else if (fog === 2) {
          const { q, r } = hex;
          expect(shown[i]).toEqual({ q, r, terrain: 'unknown', token: null, isHidden: true });
        } else {
          expect(shown[i]?.terrain).toBe(hex.terrain);
          expect(shown[i]?.token).toBeNull();
        }
      }
      // Whatever is hidden can be anything without a player noticing.
      const swapped = structuredClone(state);
      for (const i of hidden()) {
        const hex = swapped.hexes[i] as Hex;
        hex.token = hex.token === 5 ? 9 : 5;
        if (fog === 2) hex.terrain = hex.terrain === 'ore' ? 'desert' : 'ore';
        if (swapped.roll) swapped.roll.hexes = [...(swapped.roll.hexes ?? []), i];
      }
      for (const seat of [0, 1, 2]) {
        expect(game.viewFor(swapped, seat)).toEqual(viewOf(seat));
      }
      if (edges.every((_, edge) => state.roads[edge] !== null)) break;
      const random = seeded(seed);
      if (state.phase.name === 'placing') state = placeOne(state, random.int(20));
      else {
        state = {
          ...state,
          phase: { name: 'building' },
          hands: state.hands.map(() => some({ wood: 1, brick: 1 })),
        };
        const roads = spots(state).road;
        if (roads.length > 0) {
          state = play(state, { type: 'road', edge: roads[random.int(roads.length)] as number });
        }
        state = play(play(state, { type: 'end' }), { type: 'roll' }, dice(4, 4));
      }
    }
    expect(hidden().length).toBeLessThan(5);
    expect(state.log?.some((entry) => entry.type === 'explore')).toBe(true);
    state = { ...state, target: 1 };
    expect(viewOf(0).hexes).toEqual(state.hexes);
  }
});

test('what someone discovers is in the log', () => {
  const state = start(2, 1, { fog: 2 });
  const next = placeOne(state, 20);
  const found = next.log?.flatMap((entry) => (entry.type === 'explore' ? entry.hexes : [])) ?? [];
  const shown = game.viewFor(next, 0).hexes.filter(({ isHidden }) => !isHidden);
  expect(found).toHaveLength(shown.length);
  const inOrder = (hexes: { terrain: string; token: number | null }[]) =>
    hexes.map(({ terrain, token }) => `${terrain} ${token}`).sort();
  expect(inOrder(found)).toEqual(inOrder(shown));
  // The road ends the first player's go, but what it finds is still theirs.
  let all = start(2, 1, { fog: 2 });
  while (all.phase.name === 'placing') all = placeOne(all, 10);
  const log = all.log ?? [];
  const finds = log.flatMap((entry, i) => (entry.type === 'explore' ? [[entry, log[i - 1]]] : []));
  expect(finds.some(([, cause]) => cause?.type === 'build' && cause.piece === 'road')).toBe(true);
  for (const [find, cause] of finds)
    expect(cause).toMatchObject({ type: 'build', seat: find?.seat });
  expect(start().log).toEqual([]);
  expect(placeOne(start()).log?.some((entry) => entry.type === 'explore')).toBe(false);
});

test('in chaos mode a roll pays first, and then the numbers move', () => {
  const numbersOf = ({ hexes }: State) => hexes.map(({ token }) => token);
  const sorted = (state: State) => numbersOf(state).toSorted((a, b) => (a ?? 0) - (b ?? 0));
  let state: State = { ...sandbox({ chaos: true }), phase: { name: 'rolling' } };
  const hex = state.hexes.findIndex(({ token }) => token === 8);
  const { terrain } = state.hexes[hex] as Hex;
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  state.buildings[corner] = { seat: 1, isCity: false };
  const before = state;
  state = play(state, { type: 'roll' }, seededDice(4, 4));
  expect(state.roll?.gains[1]?.[terrain as 'wood']).toBeGreaterThan(0);
  expect(state.roll?.hexes).toContain(hex);
  expect(numbersOf(state)).not.toEqual(numbersOf(before));
  expect(sorted(state)).toEqual(sorted(before));
  for (let seed = 0; seed < 100; seed++) {
    state = play({ ...state, phase: { name: 'rolling' } }, { type: 'roll' }, seeded(seed));
    expect(sorted(state)).toEqual(sorted(before));
    expect(state.hexes.every((h) => (h.token === null) === (h.terrain === 'desert'))).toBe(true);
    const isRed = (i: number) => [6, 8].includes(state.hexes[i]?.token ?? 0);
    const pairs = layOut(state.hexes).edges.filter((edge) => edge.hexes.length === 2);
    expect(pairs.some((edge) => edge.hexes.every(isRed))).toBe(false);
  }
  const usual = { ...sandbox(), phase: { name: 'rolling' as const } };
  expect(numbersOf(play(usual, { type: 'roll' }, dice(4, 4)))).toEqual(numbersOf(usual));
});

test('settlements keep apart across a gap in the coast', () => {
  // Two hexes with a corner of water between them: no road can join them, but they are too close.
  const hexes = [
    { q: 0, r: 0 },
    { q: 1, r: 1 },
  ].map((position): Hex => ({ ...position, terrain: 'wood', token: 5 }));
  const { corners, edges } = layOut(hexes);
  const near = corners.findIndex(
    (corner) => corner.near.length > corner.edges.length && corner.hexes.includes(0),
  );
  const across = corners[near]?.near.find((other) => corners[other]?.hexes.includes(1)) as number;
  expect(edges.some(({ ends }) => ends.includes(near) && ends.includes(across))).toBe(false);
  const state: State = {
    ...start(),
    hexes,
    ports: [],
    buildings: corners.map(() => null),
    roads: edges.map(() => null),
  };
  const next = placeAt(state, near);
  expect(spots(next).settlement).not.toContain(across);
});

test('without a desert the robber waits off the board until a 7', () => {
  const state: State = { ...sandbox(), robber: null, phase: { name: 'rolling' } };
  state.hands = [some({}), some({})];
  const seven = play(state, { type: 'roll' }, dice(3, 4));
  expect(game.viewFor(seven, 0).targets).toHaveLength(19);
  expect(play(seven, { type: 'robber', hex: 4, victim: null }).robber).toBe(4);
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
  // Later settlements have later corners here, so the second is always the last one found.
  const { corners } = layOut(state.hexes);
  for (const [seat, hand] of state.hands.entries()) {
    const second = state.buildings.findLastIndex((building) => building?.seat === seat);
    const beside = corners[second]?.hexes.filter((hex) => state.hexes[hex]?.token) ?? [];
    expect(cards(hand)).toBe(beside.length);
  }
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

/** What the bank takes and gives, one of `get` for each time `rate` is paid. */
const swap = (give: string, get: string, rate = 4): Move =>
  ({
    type: 'trade',
    terms: { give: { ...some({}), [give]: rate }, get: { ...some({}), [get]: 1 } },
  }) as Move;

test('the bank trades 4 for 1, or better with a building on a port', () => {
  const state = sandbox();
  const { edges } = layOut(state.hexes);
  const settleAt = (resource: string | null) => {
    const port = state.ports.find((p) => p.resource === resource);
    state.buildings[edges[port?.edge ?? -1]?.ends[1] as number] = { seat: 0, isCity: false };
  };
  const trade = (from: State, give: string, get: string, rate = 4) =>
    play(from, swap(give, get, rate)).hands[0];

  expect(trade(state, 'ore', 'wood')).toMatchObject({ ore: 1, wood: 6 });
  settleAt(null);
  expect(trade(state, 'ore', 'wood', 3)).toMatchObject({ ore: 2, wood: 6 });
  settleAt('ore');
  expect(trade(state, 'ore', 'wood', 2)).toMatchObject({ ore: 3, wood: 6 });
  // Several at once, each at its own rate.
  const several = { give: some({ ore: 2, sheep: 3 }), get: some({ wood: 2 }) };
  expect(play(state, { type: 'trade', terms: several }).hands[0]).toEqual({
    wood: 7,
    brick: 5,
    sheep: 2,
    wheat: 5,
    ore: 3,
  });
  const cheap = { give: some({ ore: 2 }), get: some({ wood: 2 }) };
  expect(() => play(state, { type: 'trade', terms: cheap })).toThrow("doesn't make that trade");
  const odd = { give: some({ ore: 3 }), get: some({ wood: 1 }) };
  expect(() => play(state, { type: 'trade', terms: odd })).toThrow("doesn't make that trade");
  expect(game.viewFor(state, 0).rates).toMatchObject({ ore: 2, sheep: 3 });
  expect(game.viewFor(state, 1).rates).toMatchObject({ ore: 4, sheep: 4 });

  expect(() => trade(state, 'ore', 'ore', 2)).toThrow("doesn't make that trade");
  expect(() => play(state, { type: 'trade', give: 'ore', get: 'wood' } as never)).toThrow(
    "isn't a valid move",
  );
  expect(() => trade({ ...state, bank: { ...state.bank, wood: 0 } }, 'ore', 'wood', 2)).toThrow(
    "bank doesn't have",
  );
  expect(() => trade({ ...state, phase: { name: 'rolling' } }, 'ore', 'wood')).toThrow(
    "can't trade",
  );
  state.hands[0] = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 1 };
  expect(() => trade(state, 'ore', 'wood')).toThrow("don't have those cards");
});

const some = (cards: Partial<Hand>): Hand => ({
  wood: 0,
  brick: 0,
  sheep: 0,
  wheat: 0,
  ore: 0,
  ...cards,
});
/** Whom the game waits for. Anyone may answer offers at any time. */
const turnOf = (state: State) => (game.winners(state) ? [] : (game.turn?.(state) ?? []));
const act = (state: State, seat: number, move: unknown) =>
  playMove(game, state, seat, move, seeded(1));
const reply = (state: State, seat: number, answer: unknown) =>
  act(state, seat, { type: 'reply', offer: state.offers[0]?.id, reply: answer });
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
  const traded = reply(state, 1, { type: 'accept' });
  expect(traded.hands[0]).toMatchObject({ sheep: 3, brick: 6 });
  expect(traded.hands[1]).toMatchObject({ sheep: 7, brick: 4 });
  expect(traded).toMatchObject({ offers: [], log: [{ type: 'trade', seat: 0, other: 1 }] });
});

test('with more players, the one whose turn it is chooses among the answers', () => {
  let state = offered(4);
  state = reply(state, 1, { type: 'accept' });
  state = reply(state, 2, { type: 'decline' });
  const terms = { give: some({ sheep: 1 }), get: some({ brick: 1 }) };
  state = reply(state, 3, { type: 'counter', terms });
  expect(state.hands[0]).toMatchObject({ sheep: 5, brick: 5 });

  const offered2 = { give: some({ sheep: 2 }), get: some({ brick: 1 }) };
  const deal = (seat: number, agreed = offered2) =>
    act(state, 0, { type: 'deal', offer: state.offers[0]?.id, seat, terms: agreed });
  expect(() => deal(2)).toThrow("hasn't agreed");
  expect(deal(1).hands.map((hand) => hand.sheep)).toEqual([3, 7, 5, 5]);
  // What they agree to can change right before the click.
  expect(() => deal(3)).toThrow('just changed their answer');
  expect(deal(3, terms).hands.map((hand) => hand.sheep)).toEqual([4, 5, 5, 6]);
});

test('others can only answer open offers', () => {
  const state = offered(3);
  for (const move of [
    { type: 'end' },
    { type: 'roll' },
    { type: 'buy' },
    { type: 'road', edge: 0 },
    { type: 'robber', hex: 0, victim: null },
    swap('ore', 'wood'),
    { type: 'offer', terms: { give: some({ ore: 1 }), get: some({ wood: 1 }) } },
    { type: 'cancel', offer: state.offers[0]?.id },
  ]) {
    expect(() => act(state, 1, move)).toThrow("It isn't your turn.");
  }
  const none = some({});
  expect(() => act(state, 1, { type: 'discard', cards: none })).toThrow("don't need to discard");
  expect(() => act(state, 1, { type: 'choose', cards: none })).toThrow("don't have cards to");
  expect(() => reply(state, 0, { type: 'accept' })).toThrow("can't answer your own");
  // They close with the turn.
  const ended = act(state, 0, { type: 'end' });
  expect(ended.offers).toEqual([]);
  const late = { type: 'reply', offer: state.offers[0]?.id, reply: { type: 'accept' } };
  expect(() => act(ended, 2, late)).toThrow('no longer open');
});

test('an answer can be changed or taken back while the offer is open', () => {
  const state = offered(3);
  const terms = { give: some({ sheep: 2 }), get: some({ brick: 1 }) };
  const deal = (from: State) =>
    act(from, 0, { type: 'deal', offer: from.offers[0]?.id, seat: 1, terms });
  const accepted = reply(state, 1, { type: 'accept' });
  expect(deal(accepted).hands[1]).toMatchObject({ sheep: 7, brick: 4 });
  const undone = reply(accepted, 1, null);
  expect(undone.offers[0]?.replies).toEqual([null, null, null]);
  expect(() => deal(undone)).toThrow("hasn't agreed");
  const declined = reply(accepted, 1, { type: 'decline' });
  expect(() => deal(declined)).toThrow("hasn't agreed");
  expect(deal(reply(declined, 1, { type: 'accept' })).offers).toEqual([]);
});

test('up to 3 offers are open at once, and building goes on', () => {
  const terms = (give: Partial<Hand>) => ({ give: some(give), get: some({ brick: 1 }) });
  const offer = (from: State, give: Partial<Hand>, seed: number) =>
    playMove(game, from, 0, { type: 'offer', terms: terms(give) }, seeded(seed));
  let state = offer(offer(offered(3), { sheep: 5 }, 2), { ore: 5 }, 3);
  expect(new Set(state.offers.map(({ id }) => id)).size).toBe(3);
  expect(() => offer(state, { wheat: 1 }, 4)).toThrow('Withdraw one first');

  // A card costs a sheep and an ore, so only the offer of 2 sheep can still be paid.
  const bought = play(state, { type: 'buy' });
  expect(bought.offers.map(({ give }) => give.sheep)).toEqual([2]);

  // Another player's answer goes once they can't pay any more.
  state.hands[1] = some({ brick: 1 });
  const [first, second] = state.offers;
  for (const { id } of [first, second] as State['offers']) {
    state = act(state, 1, { type: 'reply', offer: id, reply: { type: 'accept' } });
  }
  state = act(state, 0, { type: 'deal', offer: first?.id, seat: 1, terms: terms({ sheep: 2 }) });
  // Now there are 3 sheep, so the offer of 5 closed as well.
  expect(state.offers.map(({ give }) => give.ore)).toEqual([5]);

  let poor = offer(offered(3), { ore: 1 }, 2);
  poor.hands[1] = some({ brick: 1 });
  const [sheep, ore] = poor.offers;
  for (const { id } of [sheep, ore] as State['offers']) {
    poor = act(poor, 1, { type: 'reply', offer: id, reply: { type: 'accept' } });
  }
  poor = act(poor, 0, { type: 'deal', offer: ore?.id, seat: 1, terms: terms({ ore: 1 }) });
  expect(poor.offers).toMatchObject([{ id: sheep?.id, replies: [null, null, null] }]);
});

test('a blocked player and whoever blocked them see no offers from each other', () => {
  const accepted = reply(offered(3), 1, { type: 'accept' });
  const id = accepted.offers[0]?.id;
  const terms = { give: some({ sheep: 2 }), get: some({ brick: 1 }) };
  for (const [seat, other] of [
    [0, 1],
    [1, 0],
  ] as const) {
    const state = act(accepted, seat, { type: 'block', seat: other, isBlocked: true });
    expect(game.viewFor(state, seat).blocked).toEqual([other]);
    // Only whoever blocked someone sees that they did.
    expect(game.viewFor(state, other).blocked).toEqual([]);
    expect(game.viewFor(state, 1).offers).toEqual([]);
    expect(game.viewFor(state, 0).offers[0]?.replies).toEqual([null, { type: 'blocked' }, null]);
    expect(game.viewFor(state, 2).offers).toHaveLength(1);
    expect(() => reply(state, 1, { type: 'accept' })).toThrow('no longer open');
    expect(() => act(state, 0, { type: 'deal', offer: id, seat: 1, terms })).toThrow(
      "hasn't agreed",
    );
    // Their answer from before doesn't come back.
    const allowed = act(state, seat, { type: 'block', seat: other, isBlocked: false });
    expect(game.viewFor(allowed, 1).offers[0]?.replies).toEqual([null, null, null]);
    expect(reply(allowed, 1, { type: 'accept' }).offers[0]?.replies[1]).toEqual({ type: 'accept' });
  }
  for (const seat of [0, 3, -1, 0.5]) {
    expect(() => act(accepted, 0, { type: 'block', seat, isBlocked: true })).toThrow(
      'Choose another player.',
    );
  }
});

test('a match saved with one open offer keeps it', () => {
  const { offers, ...rest } = offered(2);
  expect(game.upgrade?.({ ...rest, offer: offers[0] }, 9)).toEqual({ ...rest, offers });
  expect(game.upgrade?.({ ...rest, offer: null }, 9)).toEqual({ ...rest, offers: [] });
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

/** Seat 0 has just rolled a 7 with three players, who hold these cards. */
function sevenRolled(...hands: Hand[]) {
  const state = { ...sandbox(), hands, phase: { name: 'rolling' as const } };
  return play(state, { type: 'roll' }, dice(3, 4));
}

test('on a 7, everyone with more than 7 cards discards half at the same time', () => {
  const state = sevenRolled(some({ wood: 7 }), some({ ore: 8 }), some({ sheep: 5, wheat: 6 }));
  expect(state.phase).toEqual({ name: 'discarding', owed: [0, 4, 5] });
  expect(turnOf(state)).toEqual([1, 2]);
  const drop = (from: State, seat: number, cards: Partial<Hand>) =>
    act(from, seat, { type: 'discard', cards: some(cards) });

  expect(() => drop(state, 0, { wood: 3 })).toThrow("don't need to discard");
  expect(() => drop(state, 1, { ore: 3 })).toThrow('need to discard 4');
  expect(() => drop(state, 1, { ore: 3, wood: 1 })).toThrow("don't have those cards");
  let next = drop(state, 2, { sheep: 5 });
  expect(turnOf(next)).toEqual([1]);
  next = drop(next, 1, { ore: 4 });
  expect(next.hands.map(cards)).toEqual([7, 4, 6]);
  expect(next.bank).toMatchObject({ ore: state.bank.ore + 4, sheep: state.bank.sheep + 5 });
  expect(next.phase).toEqual({ name: 'robbing' });
  expect(turnOf(next)).toEqual([0]);
});

test('the robber must move, and steals from someone beside its new hex', () => {
  const state = sevenRolled(some({ wood: 1 }), some({ ore: 2 }), some({}));
  const hex = state.robber === 0 ? 1 : 0;
  const around = layOut(state.hexes).corners.flatMap((c, i) => (c.hexes.includes(hex) ? [i] : []));
  // Seat 2 has no cards, so only seat 1 can be robbed.
  for (const [i, seat] of [0, 1, 2].entries()) {
    state.buildings[around[i * 2] as number] = { seat, isCity: false };
  }
  const move = (to: number, victim: unknown) => act(state, 0, { type: 'robber', hex: to, victim });
  expect(() => act(state, 0, { type: 'end' })).toThrow("can't end your turn yet");
  expect(Object.values(spots(state)).flat()).toEqual([]);
  expect(() => move(state.robber as number, null)).toThrow('a different hex');
  expect(() => move(99, null)).toThrow('a different hex');
  for (const victim of [null, 0, 2]) {
    expect(() => move(hex, victim)).toThrow('Choose a player with cards');
  }
  const view = game.viewFor(state, 0);
  expect(view.targets).toHaveLength(18);
  expect(view.targets.find((target) => target.hex === hex)?.victims).toEqual([1]);
  expect(game.viewFor(state, 1).targets).toEqual([]);

  const robbed = move(hex, 1);
  expect(robbed).toMatchObject({ robber: hex, phase: { name: 'building' } });
  expect(robbed.hands[0]).toEqual(some({ wood: 1, ore: 1 }));
  expect(robbed.hands[1]).toEqual(some({ ore: 1 }));
  expect(() => act(robbed, 0, { type: 'robber', hex: 5, victim: null })).toThrow("can't move");
});

test('only the thief and the victim learn which card was stolen', () => {
  const state = sevenRolled(some({}), some({ ore: 2 }), some({ wood: 1 }));
  const hex = state.robber === 0 ? 1 : 0;
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  state.buildings[corner] = { seat: 1, isCity: false };
  const robbed = act(state, 0, { type: 'robber', hex, victim: 1 });
  const seen = [0, 1, 2].map((seat) => {
    const entry = game.viewFor(robbed, seat).log.at(-1);
    return entry?.type === 'robber' ? entry.resource : 'missing';
  });
  expect(seen).toEqual(['ore', 'ore', null]);
});

/** The sandbox with these development cards ready to play in seat 0's hand. */
function holding(...held: Card[]) {
  const state = sandbox();
  (state.cards as Cards).held[0] = held.map((card) => ({ card, isNew: false }));
  return state;
}

test('buying a card costs resources, and it can only be played from the next turn', () => {
  const state = sandbox();
  (state.cards as Cards).deck.push('knight');
  let next = play(state, { type: 'buy' });
  expect(next.hands[0]).toEqual({ wood: 5, brick: 5, sheep: 4, wheat: 4, ore: 4 });
  expect(next.bank).toMatchObject({ sheep: state.bank.sheep + 1, ore: state.bank.ore + 1 });
  expect(next.cards?.held[0]).toEqual([{ card: 'knight', isNew: true }]);
  expect(() => play(next, { type: 'play', card: 'knight' })).toThrow('only just bought it');
  next = play(next, { type: 'end' });
  expect(() => play(next, { type: 'play', card: 'knight' })).toThrow("don't have that card");
  next = play({ ...next, turn: 0 }, { type: 'play', card: 'knight' });
  expect(next.phase).toEqual({ name: 'robbing', next: 'rolling' });

  const broke = { ...sandbox(), hands: [some({ sheep: 1, wheat: 1 }), some({})] };
  expect(() => play(broke, { type: 'buy' })).toThrow("can't buy");
  expect(() => play({ ...sandbox(), phase: { name: 'rolling' } }, { type: 'buy' })).toThrow(
    "can't buy",
  );
  const empty = sandbox();
  (empty.cards as Cards).deck = [];
  expect(game.viewFor(empty, 0).canBuyCard).toBe(false);
  expect(() => play(empty, { type: 'buy' })).toThrow("can't buy");
});

test('a knight moves the robber before or after rolling, one card per turn', () => {
  for (const name of ['rolling', 'building'] as const) {
    const state: State = { ...holding('knight', 'knight'), phase: { name } };
    let next = play(state, { type: 'play', card: 'knight' });
    next = play(next, { type: 'robber', hex: state.robber === 0 ? 1 : 0, victim: null });
    expect(next.phase).toEqual({ name });
    expect(next.knights).toEqual([1, 0]);
    expect(() => play(next, { type: 'play', card: 'knight' })).toThrow('only play one');
  }
});

test('the largest army needs 3 knights, and then more than its holder', () => {
  const recruit = (state: State, seat: number) => {
    const ready = structuredClone({ ...state, turn: seat, played: false });
    ready.phase = { name: 'building' };
    (ready.cards as Cards).held[seat] = [{ card: 'knight', isNew: false }];
    return play(ready, { type: 'play', card: 'knight' });
  };
  let state = recruit(recruit(sandbox(), 0), 0);
  expect(state.largestArmy).toBeNull();
  state = recruit(state, 0);
  expect(state.largestArmy).toBe(0);
  expect(game.viewFor(state, 1).players[0]).toMatchObject({ knights: 3, points: 2 });
  for (let i = 0; i < 3; i++) state = recruit(state, 1);
  expect(state.largestArmy).toBe(0);
  expect(recruit(state, 1).largestArmy).toBe(1);
});

test('road building places 2 free roads', () => {
  const state = holding('roads');
  state.hands[0] = some({});
  expect(() => play(state, { type: 'play', card: 'roads' })).toThrow('nowhere to place a road');
  state.buildings[0] = { seat: 0, isCity: false };
  let next = play(state, { type: 'play', card: 'roads' });
  for (const left of [2, 1]) {
    expect(next.phase).toEqual({ name: 'roads', left, next: 'building' });
    expect(spots(next)).toMatchObject({ settlement: [], city: [] });
    expect(() => play(next, { type: 'end' })).toThrow("can't end your turn yet");
    next = play(next, { type: 'road', edge: spots(next).road[0] as number });
  }
  expect(next.phase).toEqual({ name: 'building' });
  expect(next.roads.filter((owner) => owner === 0)).toHaveLength(2);
  expect(next.bank).toEqual(state.bank);

  // With one road left to place, that is all it gives.
  const last = structuredClone(state);
  const { corners } = layOut(state.hexes);
  const kept = corners[0]?.edges[0];
  last.roads = last.roads.map((_, edge) =>
    edge !== kept && edge > last.roads.length - 15 ? 0 : null,
  );
  expect(last.roads.filter((owner) => owner === 0)).toHaveLength(14);
  const placed = play(play(last, { type: 'play', card: 'roads' }), {
    type: 'road',
    edge: kept as number,
  });
  expect(placed.phase).toEqual({ name: 'building' });
});

test('year of plenty takes 2 resources that the bank has', () => {
  const state = holding('plenty');
  const take = (from: State, cards: Partial<Hand>) =>
    play(from, { type: 'play', card: 'plenty', take: some(cards) });
  const next = take(state, { wood: 1, ore: 1 });
  expect(next.hands[0]).toMatchObject({ wood: 6, ore: 6 });
  expect(next.bank).toMatchObject({ wood: state.bank.wood - 1, ore: state.bank.ore - 1 });
  expect(() => take(state, { wood: 1 })).toThrow('Choose 2 resources');
  expect(() => take(state, { wood: 3 })).toThrow('Choose 2 resources');
  expect(() => take({ ...state, bank: some({ ore: 2 }) }, { wood: 2 })).toThrow("doesn't have");
  expect(take({ ...state, bank: some({ ore: 1 }) }, { ore: 1 }).hands[0]).toMatchObject({ ore: 6 });
  expect(() => take({ ...state, bank: some({}) }, {})).toThrow('nothing left');
});

test('monopoly takes all of one resource from everyone', () => {
  const state = holding('monopoly');
  state.hands.push(some({ wood: 1 }));
  const next = play(state, { type: 'play', card: 'monopoly', resource: 'ore' });
  expect(next.hands.map((hand) => hand.ore)).toEqual([10, 0, 0]);
  expect(next.hands.map((hand) => hand.wood)).toEqual([5, 5, 1]);
  expect(next.log?.at(-1)).toMatchObject({ card: 'monopoly', gained: some({ ore: 5 }) });
});

test('development cards stay secret, and hidden points can win the game', () => {
  const state = holding('point', 'monopoly');
  const mine = game.viewFor(state, 0);
  const theirs = game.viewFor(state, 1);
  expect(mine.held.map(({ card }) => card)).toEqual(['point', 'monopoly']);
  expect(mine.players[0]).toMatchObject({ points: 1, developmentCards: 2 });
  expect(theirs.players[0]).toMatchObject({ points: 0, developmentCards: 2 });
  expect(theirs).toMatchObject({ held: [], deckLeft: 25 });
  for (const secret of ['cards', 'deck', 'hands']) expect(theirs).not.toHaveProperty(secret);
  // How many of each the deck started with is no secret.
  expect(JSON.stringify({ ...theirs, deckCounts: null })).not.toMatch(/monopoly|"point"/);

  const close = { ...holding('point'), target: 2 };
  expect(game.winners(close)).toBeNull();
  (close.cards as Cards).deck.push('point');
  const won = play(close, { type: 'buy' });
  expect(game.winners(won)).toEqual([0]);
  expect(game.viewFor(won, 1).players[0]?.points).toBe(2);
});

/** The 6 edges around the middle hex, in order, and the corner between each and the next. */
function ringOf(state: State) {
  const { edges } = layOut(state.hexes);
  // The regular map has 19 hexes, listed from top to bottom.
  const middle = 9;
  const around = edges.flatMap((edge, i) => (edge.hexes.includes(middle) ? [i] : []));
  const ring = [around.shift() as number];
  const between: number[] = [];
  let corner = edges[ring[0] as number]?.ends[1] as number;
  while (ring.length <= 6) {
    between.push(corner);
    const at = around.findIndex((edge) => edges[edge]?.ends.includes(corner));
    if (at < 0) break;
    const [edge] = around.splice(at, 1) as [number];
    ring.push(edge);
    corner = edges[edge]?.ends.find((end) => end !== corner) as number;
  }
  return { ring, between };
}

test('a road is measured along its longest line, and opponents can cut it', () => {
  const state = sandbox();
  const { ring, between } = ringOf(state);
  expect([ring.length, between.length]).toEqual([6, 6]);
  const length = () => roadLengthOf(state, 0);
  expect(length()).toBe(0);
  for (const edge of ring.slice(0, 5)) state.roads[edge] = 0;
  expect(length()).toBe(5);
  // A side branch in the middle of the line doesn't add to it.
  const branch = layOut(state.hexes).corners[between[2] as number]?.edges.find(
    (edge) => !ring.includes(edge),
  ) as number;
  state.roads[branch] = 0;
  expect(length()).toBe(5);
  state.roads[branch] = null;

  // Your own building doesn't cut it. An opponent's does.
  state.buildings[between[1] as number] = { seat: 0, isCity: false };
  expect(length()).toBe(5);
  state.buildings[between[1] as number] = { seat: 1, isCity: false };
  expect(length()).toBe(3);

  // A closed loop counts every road, with one opponent on it too. Two of them split it.
  state.roads[ring[5] as number] = 0;
  expect(length()).toBe(6);
  state.buildings[between[4] as number] = { seat: 1, isCity: false };
  expect(length()).toBe(3);
});

test('the longest road needs 5, survives a tie, and is lost when it is cut', () => {
  const state = sandbox();
  const { ring, between } = ringOf(state);
  for (const edge of ring.slice(0, 4)) state.roads[edge] = 0;
  const { corners, edges } = layOut(state.hexes);
  let next = play(state, { type: 'road', edge: ring[4] as number });
  expect(next.longestRoad).toBe(0);
  expect(game.viewFor(next, 1).players[0]).toMatchObject({ points: 2, roadLength: 5 });

  // Seat 1 has a road up to the corner in the middle of seat 0's line, and settles there.
  const corner = between[1] as number;
  const theirs = corners[corner]?.edges.find((edge) => !ring.includes(edge)) as number;
  next.roads[theirs] = 1;
  next = play({ ...next, turn: 1 }, { type: 'settlement', corner });
  expect(next.longestRoad).toBeNull();
  expect(edges[theirs]?.ends).toContain(corner);

  const tie = sandbox();
  tie.hands.push(some({}));
  const lines = [5, 5, 0];
  const award = (holder: number | null, ...lengths: number[]) => {
    const { edges: all, corners: points } = layOut(tie.hexes);
    const taken = new Set<number>();
    const next = structuredClone({ ...tie, longestRoad: holder });
    next.roads = next.roads.map(() => null);
    for (const [seat, wanted] of lengths.entries()) {
      // A line that never touches a corner already in use.
      const walk = (at: number, path: number[]): number[] | null => {
        if (path.length === wanted) return path;
        taken.add(at);
        for (const edge of points[at]?.edges ?? []) {
          const end = all[edge]?.ends.find((other) => other !== at) as number;
          if (taken.has(end)) continue;
          const found = walk(end, [...path, edge]);
          if (found) {
            taken.add(end);
            return found;
          }
        }
        taken.delete(at);
        return null;
      };
      const line = points.map((_, i) => i).filter((i) => !taken.has(i));
      const path = line.reduce<number[] | null>((found, i) => found ?? walk(i, []), null);
      for (const edge of path ?? []) next.roads[edge] = seat;
      expect(roadLengthOf(next, seat)).toBe(wanted);
    }
    updateLongestRoad(next);
    const { longestRoad } = next;
    // Everyone hears about a change, and about nothing else.
    const news =
      longestRoad === holder
        ? []
        : longestRoad === null
          ? [{ type: 'lost', seat: holder }]
          : [{ type: 'award', award: 'road', seat: longestRoad, from: holder }];
    expect(next.log).toMatchObject(news);
    expect(next.log).toHaveLength(news.length);
    return longestRoad;
  };
  expect(award(null, 4, 3)).toBeNull();
  expect(award(1, ...lines)).toBe(1);
  expect(award(0, 5, 6)).toBe(1);
  expect(award(2, ...lines)).toBeNull();
});

test('the log says what happened, without giving secrets away', () => {
  let state = sandbox();
  (state.cards as Cards).deck.push('monopoly');
  state = play(state, swap('wood', 'ore'));
  state = play(state, { type: 'buy' });
  state = play(state, { type: 'end' });
  state = play(state, { type: 'roll' }, dice(1, 2));
  const { log } = game.viewFor(state, 1);
  expect(log).toMatchObject([
    { id: 1, type: 'bank', seat: 0, give: some({ wood: 4 }), get: some({ ore: 1 }) },
    { id: 2, type: 'buy', seat: 0 },
    { id: 3, type: 'roll', seat: 1, dice: [1, 2] },
  ]);
  expect(JSON.stringify(log)).not.toContain('monopoly');

  // Unknown fields from older or future saved matches are never passed on.
  const view = game.viewFor({ ...state, robbery: { resource: 'ore' } } as State, 1);
  expect(view).not.toHaveProperty('robbery');

  for (let i = 0; i < 250; i++) addToLog(state, { type: 'buy', seat: 0 });
  expect(state.log).toHaveLength(200);
  expect(state.log?.at(-1)?.id).toBe(253);
});

test('the host chooses how many points win', () => {
  expect(start().target).toBe(10);
  const state = sandbox({ target: 5 });
  for (const corner of [0, 20, 40]) state.buildings[corner] = { seat: 0, isCity: corner > 0 };
  expect(game.winners(state)).toEqual([0]);
});

test('gentle start: a 7 does nothing and knights wait until everyone has had two turns', () => {
  let state = sandbox({ gentleStart: true });
  state.hands[1] = some({ wood: 9 });
  (state.cards as Cards).held = [0, 1].map(() => [{ card: 'knight', isNew: false }]);
  for (let turn = 0; turn < 4; turn++) {
    expect(game.viewFor(state, 0).isGentle).toBe(true);
    expect(() => play(state, { type: 'play', card: 'knight' })).toThrow('had two turns');
    state = play(state, { type: 'end' });
    if (turn < 3) {
      state = play(state, { type: 'roll' }, dice(3, 4));
      expect(state.phase).toEqual({ name: 'building' });
      expect(state.log?.at(-1)?.type).toBe('gentle');
    }
  }
  expect(game.viewFor(state, 0).isGentle).toBe(false);
  expect(play(state, { type: 'play', card: 'knight' }).phase.name).toBe('robbing');
  expect(play(state, { type: 'roll' }, dice(3, 4)).phase.name).toBe('discarding');
});

test('fairer dice: 30 rolls never repeat a result, and the deck stays secret', () => {
  const random = seeded(5);
  let state = sandbox({ fairDice: true });
  const rollMany = () =>
    Array.from({ length: 30 }, () => {
      state = play({ ...state, phase: { name: 'rolling' } }, { type: 'roll' }, random);
      return state.roll?.dice.join();
    });
  for (let round = 0; round < 3; round++) {
    expect(new Set(rollMany()).size).toBe(30);
    expect(state.diceDeck).toHaveLength(6);
  }
  expect(game.viewFor(state, 0)).not.toHaveProperty('diceDeck');
});

test('protecting the trailing player keeps the robber away from them', () => {
  const state = { ...sandbox({ protectTrailing: true }), phase: { name: 'rolling' as const } };
  state.hands = [some({}), some({ ore: 1 })];
  const hex = state.robber === 0 ? 1 : 0;
  const around = layOut(state.hexes).corners.flatMap((c, i) => (c.hexes.includes(hex) ? [i] : []));
  state.buildings[around[0] as number] = { seat: 1, isCity: true };
  let next = play(state, { type: 'roll' }, dice(3, 4));
  const allowed = () => game.viewFor(next, 0).targets.map((target) => target.hex);
  expect(allowed()).not.toContain(hex);
  expect(allowed().length).toBeGreaterThan(0);
  expect(() => play(next, { type: 'robber', hex, victim: 1 })).toThrow('That hex is protected');

  // A secret point doesn't count, but one everyone can see does.
  (next.cards as Cards).held[1] = [{ card: 'point', isNew: false }];
  expect(allowed()).not.toContain(hex);
  next = { ...next, longestRoad: 1 };
  expect(allowed()).toContain(hex);

  // With nowhere to go, the robber stays and the turn carries on.
  // Each hex gets a building of someone with a single point.
  const many = structuredClone(state) as State;
  many.buildings = many.buildings.map(() => null);
  many.hands = Array.from({ length: 19 }, () => some({ ore: 1 }));
  many.hands[0] = some({});
  for (const i of many.hexes.keys()) {
    const free = layOut(many.hexes).corners.findIndex(
      (c, at) => c.hexes.includes(i) && !many.buildings[at],
    );
    many.buildings[free] = { seat: (i % 18) + 1, isCity: false };
  }
  const stuck = play(many, { type: 'roll' }, dice(3, 4));
  expect(stuck).toMatchObject({ phase: { name: 'building' }, robber: many.robber });
  expect(stuck.log?.at(-1)?.type).toBe('stuck');
});

test('catch-up tokens come from rolls that give nothing, and trade with the bank like any resource', () => {
  let state = sandbox({ catchUp: true });
  const roll = (...shown: [number, number]) => {
    state = play({ ...state, phase: { name: 'rolling' } }, { type: 'roll' }, dice(...shown));
  };
  const hex = state.hexes.findIndex(({ token }) => token === 6);
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  state.buildings[corner] = { seat: 1, isCity: false };
  roll(3, 3);
  expect(state.tokens).toEqual([1, 0]);
  state.hands = [some({}), some({})];
  roll(3, 4);
  expect(state.tokens).toEqual([1, 0]);

  state = { ...state, phase: { name: 'building' }, tokens: [3, 9] };
  const tokens = swap('token', 'ore');
  expect(() => play(state, tokens)).toThrow("don't have those cards");
  state.tokens = [5, 9];
  const next = play(state, tokens);
  expect(next.tokens).toEqual([1, 9]);
  expect(next.hands[0]).toEqual(some({ ore: 1 }));
  expect(next.bank.ore).toBe(state.bank.ore - 1);
  expect(game.viewFor(next, 1).tokens).toEqual([1, 9]);
  const empty = { ...state, bank: some({}) };
  expect(() => play(empty, tokens)).toThrow("bank doesn't have");
  // The bank never gives tokens.
  state.hands[0] = some({ ore: 4 });
  expect(() => play(state, swap('ore', 'token'))).toThrow("doesn't make that trade");

  // A 3:1 port helps, and a 2:1 port doesn't.
  const { edges } = layOut(state.hexes);
  for (const [resource, rate] of [
    [null, 3],
    ['ore', 4],
  ] as const) {
    const port = state.ports.find((found) => found.resource === resource);
    const corner = edges[port?.edge as number]?.ends[0] as number;
    const buildings = state.buildings.with(corner, { seat: 0, isCity: false });
    const atPort = { ...state, buildings };
    expect(game.viewFor(atPort, 0).rates.token).toBe(rate);
    expect(play(atPort, swap('token', 'ore', rate)).tokens).toEqual([5 - rate, 9]);
  }

  // Without the rule there are none.
  const off = play({ ...sandbox(), phase: { name: 'rolling' } }, { type: 'roll' }, dice(1, 1));
  expect(off.tokens).toEqual([0, 0]);
});

test('players can trade tokens like cards', () => {
  const state = { ...sandbox({ catchUp: true }), tokens: [2, 1] };
  const offer = (from: State, give: object, get: object) =>
    act(from, 0, { type: 'offer', terms: { give, get } });
  const accept = (from: State) =>
    act(from, 1, { type: 'reply', offer: from.offers[0]?.id, reply: { type: 'accept' } });

  // A sheep and 2 tokens for a brick.
  const traded = accept(offer(state, { ...some({ sheep: 1 }), token: 2 }, some({ brick: 1 })));
  expect(traded.tokens).toEqual([0, 3]);
  expect(traded.hands[0]).toMatchObject({ sheep: 4, brick: 6 });
  expect(traded.hands[1]).toMatchObject({ sheep: 6, brick: 4 });
  // And the other way round, with nothing but tokens on one side.
  expect(accept(offer(traded, some({ ore: 1 }), { ...some({}), token: 3 })).tokens).toEqual([3, 0]);

  const brick = some({ brick: 1 });
  expect(() => offer(state, { ...some({}), token: 3 }, brick)).toThrow("doesn't have those cards");
  expect(() => offer(state, brick, { ...some({}), token: 2 })).toThrow('too few');
  const both = { ...some({}), token: 1 };
  expect(() => offer(state, both, both)).toThrow('Both sides must give');
  for (const token of [-1, 0.5, '1', null]) {
    expect(() => offer(state, { ...some({ sheep: 1 }), token }, brick)).toThrow(
      "isn't a valid move",
    );
  }
  // Without the house rule nobody has any.
  expect(() => offer(sandbox(), { ...some({}), token: 1 }, brick)).toThrow("doesn't have those");
});

test('when time runs out, starting pieces are placed at random', () => {
  let state = start(3, 1, { turnSeconds: 30 });
  const ids: unknown[] = [];
  while (state.phase.name === 'placing') {
    const [countdown, ...others] = game.countdowns?.(state) ?? [];
    // The first to place needs time to look at the map.
    expect([countdown?.seconds, others]).toEqual([ids.length === 0 ? 90 : 30, []]);
    ids.push(countdown?.id);
    // Someone who has only placed their settlement still gets the road.
    if (ids.length === 2) {
      state = play(state, { type: 'settlement', corner: spots(state).settlement[0] as number });
      expect(game.countdowns?.(state)[0]?.id).toBe(ids[1]);
    }
    state = game.timeUp?.(state, seeded(ids.length)) as State;
  }
  expect(new Set(ids).size).toBe(6);
  expect(state).toMatchObject({ turn: 0, phase: { name: 'rolling' } });
  expect(state.buildings.filter(Boolean)).toHaveLength(6);
  expect(state.roads.filter((owner) => owner !== null)).toHaveLength(6);
});

test('rolling, discarding and the robber have their own time, and the turn waits', () => {
  const timeUp = (from: State, random = seeded(3)) => game.timeUp?.(from, random) as State;
  const timed = (from: State) => game.countdowns?.(from).map(({ id, seconds }) => [id, seconds]);
  const state: State = { ...sandbox({ turnSeconds: 60 }), phase: { name: 'rolling' } };
  state.hands = [some({ ore: 1 }), some({ wood: 9 })];
  const turn = ['turn-0', 60];
  expect(timed(state)).toEqual([['roll', 10]]);

  // A late roll is made for you, and then your turn starts.
  const late = timeUp(state, dice(2, 1));
  expect(late).toMatchObject({ turn: 0, phase: { name: 'building' } });
  expect(timed(late)).toEqual([turn]);
  const next = timeUp(late);
  expect(next).toMatchObject({ turn: 1, phase: { name: 'rolling' } });
  expect(next.log?.filter(({ type }) => type === 'timeout')).toHaveLength(2);

  const seven = timeUp(state, dice(3, 4));
  expect(seven).toMatchObject({ turn: 0, phase: { name: 'discarding', owed: [0, 4] } });
  expect(timed(seven)).toEqual([turn, ['discarding', 30]]);
  const discarded = timeUp(seven);
  expect(cards(discarded.hands[1] as Hand)).toBe(5);
  expect(timed(discarded)).toEqual([turn, ['robbing', 30]]);
  const robbed = timeUp(discarded);
  expect(robbed).toMatchObject({ turn: 0, phase: { name: 'building' } });
  expect(robbed.robber).not.toBe(state.robber);
  expect(timed(robbed)).toEqual([turn]);

  // Playing a card first makes the roll wait instead.
  (state.cards as Cards).held[0] = [{ card: 'knight', isNew: false }];
  const knight = play(state, { type: 'play', card: 'knight' });
  expect(timed(knight)).toEqual([
    ['roll', 10],
    ['robbing', 30],
  ]);

  // Free roads that were not placed yet are placed, and the turn goes on.
  const roads: State = {
    ...placeAll(),
    turnSeconds: 60,
    phase: { name: 'roads', left: 2, next: 'building' },
  };
  expect(timed(roads)).toEqual([turn, ['roads', 30]]);
  expect(timeUp(roads)).toMatchObject({ turn: 0, phase: { name: 'building' } });
  expect(timeUp(roads).roads.filter((owner) => owner === 0)).toHaveLength(4);
});

test('building, trading and cards give the turn more time, up to a limit', () => {
  const bonus = (from: State) => game.countdowns?.(from)[0]?.bonus;
  const state = sandbox({ turnSeconds: 60 });
  state.hands[0] = some({ wood: 40, sheep: 1, wheat: 1, ore: 1 });
  (state.cards as Cards).held[0] = [{ card: 'knight', isNew: false }];
  expect(bonus(state)).toBe(0);

  expect(bonus(play(state, { type: 'buy' }))).toBe(20);
  expect(bonus(play(state, swap('wood', 'ore')))).toBe(20);
  expect(play(state, { type: 'play', card: 'knight' }).bonusSeconds).toBe(40);

  // An offer gives nothing until someone takes it.
  const offered = play(state, {
    type: 'offer',
    terms: { give: some({ wood: 1 }), get: some({ ore: 1 }) },
  } as Move);
  expect(bonus(offered)).toBe(0);
  const id = offered.offers[0]?.id as number;
  expect(bonus(play(offered, { type: 'cancel', offer: id }))).toBe(0);
  const reply = { type: 'reply', offer: id, reply: { type: 'accept' } } as Move;
  expect(bonus(playMove(game, offered, 1, reply, seeded(1)))).toBe(20);

  let busy = state;
  for (let i = 0; i < 8; i++) busy = play(busy, swap('wood', 'ore'));
  expect(bonus(busy)).toBe(120);
  expect(play(busy, { type: 'end' }).bonusSeconds).toBe(0);

  // Starting pieces give none, and pieces built later do.
  const placed = placeAll();
  expect(placed.bonusSeconds).toBe(0);
  const builder: State = { ...placed, turn: 0, phase: { name: 'building' }, turnSeconds: 60 };
  builder.hands[0] = some({ wood: 5, brick: 5 });
  const edge = spots(builder).road[0] as number;
  expect(bonus(play(builder, { type: 'road', edge }))).toBe(20);
});

test('a game nobody plays keeps going by itself', () => {
  const on = { gentleStart: true, fairDice: true, protectTrailing: true, catchUp: true };
  for (const chosen of [{}, on]) {
    const random = seeded(4);
    let state = start(4, 4, { ...chosen, turnSeconds: 30 });
    for (let i = 0; i < 600; i++) {
      const before = JSON.stringify(game.countdowns?.(state));
      state = game.timeUp?.(state, random) as State;
      expect(JSON.stringify(game.countdowns?.(state))).not.toBe(before);
      for (const resource of RESOURCES) {
        const held = state.hands.reduce((sum, hand) => sum + hand[resource], 0);
        expect(held + state.bank[resource]).toBe(19);
      }
    }
    expect(state.turnsTaken).toBeGreaterThan(200);
  }
  // Without the timer, nothing is timed.
  expect(game.countdowns?.(start())).toEqual([]);
});

test('final scores include hidden points', () => {
  const state = sandbox();
  state.buildings[0] = { seat: 1, isCity: true };
  (state.cards as Cards).held[1] = [{ card: 'point', isNew: true }];
  expect(game.scores?.(state)).toEqual([0, 3]);
});

test('a match saved before player trading existed carries on', () => {
  const {
    offers: _,
    log: _log,
    cards: _cards,
    played: _played,
    knights: _knights,
    longestRoad: _longest,
    largestArmy: _largest,
    rules: _rules,
    tokens: _tokens,
    turnsTaken: _turns,
    ...before
  } = placeAll();
  const saved = game.upgrade?.(before, 1) as State;
  expect(game.viewFor(saved, 0)).toMatchObject({ held: [], deckLeft: 25, log: [] });
  const rolled = play(saved, { type: 'roll' }, dice(2, 4));
  expect(game.viewFor(rolled, 1).hand).toEqual(rolled.hands[1]);
  expect(play(rolled, { type: 'end' }).turn).toBe(1);
  const rich = { ...rolled, hands: rolled.hands.map(() => some({ sheep: 1, wheat: 1, ore: 1 })) };
  const bought = play(rich, { type: 'buy' });
  expect(bought.cards?.held.map((held) => held.length)).toEqual([1, 0]);
  expect(bought.cards?.deck).toHaveLength(24);
});

test('a turn is roll, then build, then end', () => {
  const state = placeAll();
  expect(() => play(state, { type: 'end' })).toThrow("can't end your turn yet");
  expect(Object.values(spots(state)).flat()).toEqual([]);
  const rolled = play(state, { type: 'roll' }, dice(2, 4));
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

/** A hex with a number, one of its corners, and the dice that roll it. */
function paidHex(state: State, skip: number[] = []) {
  const hex = state.hexes.findIndex(
    ({ token }, i) => token !== null && i !== state.robber && !skip.includes(i),
  );
  const token = state.hexes[hex]?.token as number;
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  const low = Math.max(1, token - 6);
  return { hex, corner, shown: [low, token - low] as [number, number] };
}

test('the Rogue moves at the chosen pace, and takes a card for the bank', () => {
  const rolling = (chosen: Options): State => ({
    ...sandbox(chosen),
    phase: { name: 'rolling' },
  });
  const total = (state: State) => state.hands.reduce((sum, hand) => sum + cards(hand), 0);
  const count = (state: State) => state.log?.filter(({ type }) => type === 'rogue').length;

  const none = play(rolling({}), { type: 'roll' }, seededDice(3, 4));
  expect(none.rogue).toBeUndefined();

  const onSeven = rolling({ rogue: 1 });
  // Someone lives beside every hex.
  onSeven.buildings = onSeven.buildings.map((_, i) => ({ seat: i % 2, isCity: false }));
  onSeven.target = 1000;
  expect(count(play(onSeven, { type: 'roll' }, seededDice(3, 3)))).toBe(0);
  // Ten cards each, so the 7 also makes people discard, counted after the Rogue took one.
  const seven = play(onSeven, { type: 'roll' }, seededDice(3, 4));
  expect(total(seven)).toBe(49);
  expect(Object.values(seven.bank).reduce((a, b) => a + b)).toBe(5 * 19 + 1);
  expect(seven.rogue).not.toBe(seven.robber);

  let round = rolling({ rogue: 2 });
  for (let turn = 1; turn <= 6; turn++) {
    round = play(round, { type: 'roll' }, seededDice(1, 1));
    round = play(round, { type: 'end' });
    expect(count(round)).toBe(Math.floor(turn / 2));
  }

  let every = rolling({ rogue: 3 });
  for (let turn = 1; turn <= 5; turn++) {
    const before = every.rogue;
    every = play(every, { type: 'roll' }, seededDice(1, 1));
    expect(count(every)).toBe(turn);
    expect(every.rogue).not.toBe(before);
    every = play(every, { type: 'end' });
  }
});

test('the Rogue only takes from someone beside its hex', () => {
  let robbed = 0;
  for (let seed = 0; seed < 60; seed++) {
    const state: State = { ...sandbox({ rogue: 3 }), phase: { name: 'rolling' } };
    const { corner } = paidHex(state);
    state.buildings[corner] = { seat: 1, isCity: false };
    const next = play(state, { type: 'roll' }, seeded(seed));
    const entry = next.log?.find(({ type }) => type === 'rogue');
    const isBeside = layOut(state.hexes).corners[corner]?.hexes.includes(next.rogue as number);
    expect(entry).toMatchObject({ victim: isBeside ? 1 : null });
    if (isBeside) robbed++;
  }
  expect(robbed).toBeGreaterThan(0);
  expect(robbed).toBeLessThan(60);
});

test('the Merchant starts on the desert, unless that would give it away', () => {
  const state = start(2, 1, { merchant: true });
  expect(state.hexes[state.merchant as number]?.terrain).toBe('desert');
  expect(start(2, 1, { merchant: true, fog: 2 }).merchant).toBeNull();
  expect(start(2, 1).merchant).toBeNull();
});

test('the host chooses how many cards are safe from a 7', () => {
  const roll = (discardLimit: number) => {
    const state: State = { ...sandbox({ discardLimit }), phase: { name: 'rolling' } };
    state.hands = [
      { wood: 9, brick: 0, sheep: 0, wheat: 0, ore: 0 },
      { wood: 8, brick: 0, sheep: 0, wheat: 0, ore: 0 },
    ];
    return play(state, { type: 'roll' }, seededDice(3, 4)).phase;
  };
  expect(roll(7)).toEqual({ name: 'discarding', owed: [4, 4] });
  expect(roll(8)).toEqual({ name: 'discarding', owed: [4, 0] });
  expect(roll(9).name).toBe('robbing');
});

test('a player sees their own points and what the others see', () => {
  const state = sandbox();
  (state.cards as Cards).held[0] = [{ card: 'point', isNew: true }];
  expect(game.viewFor(state, 0).players[0]).toMatchObject({ points: 1, shownPoints: 0 });
  expect(game.viewFor(state, 1).players[0]).toMatchObject({ points: 0, shownPoints: 0 });
});

test('the Rogue blocks its hex, and leaves protected players and a gentle start alone', () => {
  const state: State = { ...sandbox({ rogue: 3 }), phase: { name: 'rolling' } };
  const { hex, corner, shown } = paidHex(state);
  state.buildings[corner] = { seat: 1, isCity: true };
  state.rogue = hex;
  const rolled = play(state, { type: 'roll' }, seededDice(...shown));
  const { terrain } = state.hexes[hex] as Hex;
  expect(rolled.roll?.gains[1]?.[terrain as keyof Hand]).toBeLessThan(2);
  expect(rolled.roll?.blocked).toEqual([hex]);
  expect(rolled.rogue).not.toBe(hex);

  const gentle: State = {
    ...sandbox({ rogue: 3, gentleStart: true }),
    phase: { name: 'rolling' },
  };
  expect(play(gentle, { type: 'roll' }, seededDice(1, 1)).rogue).toBeUndefined();

  for (let seed = 0; seed < 30; seed++) {
    const safe: State = {
      ...sandbox({ rogue: 1, protectTrailing: true }),
      phase: { name: 'rolling' },
    };
    safe.buildings[corner] = { seat: 1, isCity: true };
    safe.largestArmy = 0;
    safe.buildings[layOut(safe.hexes).corners.length - 1] = { seat: 0, isCity: true };
    const left = [3, 4];
    const rest = seeded(seed);
    const random = createRandom((max) =>
      left.length > 0 ? (left.shift() as number) - 1 : rest.int(max),
    );
    const moved = play(safe, { type: 'roll' }, random);
    expect(cards(moved.hands[1] as Hand)).toBe(25);
    expect(layOut(safe.hexes).corners[corner]?.hexes).not.toContain(moved.rogue);
  }
});

test('a knight moves the robber or the Merchant, but a 7 only the robber', () => {
  const state = sandbox({ merchant: true });
  (state.cards as Cards).held[0] = [{ card: 'knight', isNew: false }];
  const played = play(state, { type: 'play', card: 'knight' });
  const view = game.viewFor(played, 0);
  expect(view.targets).toHaveLength(18);
  // Both start on the desert.
  expect(state.merchant).toBe(state.robber);
  expect(view.merchantSpots).toHaveLength(18);
  expect(game.viewFor(played, 1).merchantSpots).toEqual([]);
  const moved = play(played, { type: 'merchant', hex: 4 });
  expect(moved).toMatchObject({ merchant: 4, robber: state.robber, phase: { name: 'building' } });
  expect(moved.knights).toEqual([1, 0]);
  expect(() => play(moved, { type: 'merchant', hex: 5 })).toThrow("can't move the Merchant");
  for (const hex of [-1, 0.5, 99]) {
    expect(() => play(played, { type: 'merchant', hex })).toThrow("can't move the Merchant");
  }

  const seven: State = { ...sandbox({ merchant: true }), phase: { name: 'robbing' } };
  expect(game.viewFor(seven, 0).merchantSpots).toEqual([]);
  expect(() => play(seven, { type: 'merchant', hex: 4 })).toThrow("can't move the Merchant");

  // Without the rule there is no choice. With it, a protected map still leaves the Merchant.
  const plain = sandbox();
  (plain.cards as Cards).held[0] = [{ card: 'knight', isNew: false }];
  expect(game.viewFor(play(plain, { type: 'play', card: 'knight' }), 0).merchantSpots).toEqual([]);
});

test("everyone beside the Merchant's hex chooses their cards", () => {
  const state: State = {
    ...sandbox({ merchant: true, catchUp: true }),
    phase: { name: 'rolling' },
    turnSeconds: 60,
  };
  const { hex, shown } = paidHex(state);
  const beside = layOut(state.hexes).corners.flatMap(({ hexes }, corner) =>
    hexes.includes(hex) ? [corner] : [],
  );
  state.buildings[beside[0] as number] = { seat: 0, isCity: false };
  state.buildings[beside.at(-1) as number] = { seat: 1, isCity: true };
  state.merchant = hex;
  const rolled = play(state, { type: 'roll' }, seededDice(...shown));
  expect(rolled.phase).toMatchObject({ name: 'choosing', owed: [1, 2] });
  expect(turnOf(rolled)).toEqual([0, 1]);
  // Choosing counts as getting something.
  expect(rolled.tokens).toEqual([0, 0]);
  expect(() => play(rolled, { type: 'end' })).toThrow("can't end your turn yet");
  expect(() => act(rolled, 1, { type: 'choose', cards: some({ ore: 1 }) })).toThrow('Choose 2');

  const chosen = act(rolled, 1, { type: 'choose', cards: some({ ore: 1, wood: 1 }) });
  expect(chosen.hands[1]?.ore).toBe((rolled.hands[1]?.ore ?? 0) + 1);
  expect(chosen.bank.ore).toBe(rolled.bank.ore - 1);
  expect(turnOf(chosen)).toEqual([0]);
  const done = act(chosen, 0, { type: 'choose', cards: some({ brick: 1 }) });
  expect(done.phase).toEqual({ name: 'building' });

  expect(game.countdowns?.(rolled).map(({ id }) => id)).toEqual(['turn-0', 'choosing']);
  const late = game.timeUp?.(rolled, seeded(3)) as State;
  expect(late.phase).toEqual({ name: 'building' });
  expect(late.hands.map(cards)).toEqual(rolled.hands.map((hand, i) => cards(hand) + 1 + i));

  // With one card left in the bank, the first to choose gets it.
  const empty = { ...rolled, bank: some({ sheep: 1 }) };
  expect(() => act(empty, 1, { type: 'choose', cards: some({ ore: 1 }) })).toThrow('bank');
  const last = act(empty, 1, { type: 'choose', cards: some({ sheep: 1 }) });
  expect(last.phase).toEqual({ name: 'building' });

  const blocked = play({ ...state, robber: hex }, { type: 'roll' }, seededDice(...shown));
  expect(blocked.phase).toEqual({ name: 'building' });
});

test('king of the hill: a clear lead must last a full round', () => {
  const state = sandbox({ kingOfTheHill: true, target: 5 });
  const give = (to: State, seat: number, count: number) => {
    const open = to.buildings.flatMap((building, corner) => (building ? [] : [corner]));
    for (const corner of open.slice(0, count)) to.buildings[corner] = { seat, isCity: false };
  };
  const pass = (from: State) => {
    const ended = play(from, { type: 'end' });
    return ended.phase.name === 'rolling' && !game.winners(ended)
      ? play(ended, { type: 'roll' }, seededDice(1, 1))
      : ended;
  };
  give(state, 0, 4);
  (state.cards as Cards).held[0] = [{ card: 'point', isNew: true }];
  (state.cards as Cards).held[1] = [{ card: 'point', isNew: true }];
  expect(game.viewFor(state, 1).players[0]?.points).toBe(4);
  const { wood } = game.viewFor(state, state.turn).rates;
  const crowned = play(state, swap('wood', 'ore', wood));
  expect(crowned.king).toBe(0);
  expect(game.winners(crowned)).toBeNull();
  // The king's secret points are shown.
  expect(game.viewFor(crowned, 1)).toMatchObject({ king: 0, players: [{ points: 5 }, {}] });

  const next = pass(crowned);
  expect(game.winners(next)).toBeNull();
  expect(game.winners(pass(next))).toEqual([0]);

  // A tie, even one with a secret point, means the game goes on.
  const tied = structuredClone(next);
  give(tied, 1, 4);
  expect(game.viewFor(tied, 0).players[1]?.points).toBe(4);
  const undecided = play(tied, { type: 'end' });
  expect(game.winners(undecided)).toBeNull();
  expect(undecided.log?.some(({ type }) => type === 'dethroned')).toBe(true);

  // Whoever overtakes the king takes the crown, and needs a round of their own.
  const beaten = structuredClone(next);
  give(beaten, 1, 6);
  const rate = game.viewFor(beaten, beaten.turn).rates.wood;
  const overtaken = play(beaten, swap('wood', 'ore', rate));
  expect(overtaken.king).toBe(1);
  expect(game.winners(pass(pass(overtaken)))).toEqual([1]);
});

/**
 * Everyone takes what the Merchant owes them. After a 7, everyone discards their first cards. Then
 * the robber or the Merchant goes somewhere random.
 */
function settle(before: State, random: Random) {
  let state = before;
  while (state.phase.name === 'choosing') {
    const seat = turnOf(state)[0] as number;
    const chosen = randomCards(state.bank, choiceFor(state, seat), random);
    state = act(state, seat, { type: 'choose', cards: chosen });
  }
  while (state.phase.name === 'discarding') {
    const seat = turnOf(state)[0] as number;
    let owed = state.phase.owed[seat] as number;
    const dropped = some({});
    for (const resource of RESOURCES) {
      dropped[resource] = Math.min(owed, state.hands[seat]?.[resource] ?? 0);
      owed -= dropped[resource];
    }
    state = act(state, seat, { type: 'discard', cards: dropped });
  }
  if (state.phase.name !== 'robbing') return state;
  const { merchantSpots } = game.viewFor(state, state.turn);
  if (merchantSpots.length > 0 && random.int(2) === 0) {
    return play(state, { type: 'merchant', hex: random.shuffle(merchantSpots)[0] as number });
  }
  const [{ hex, victims }] = random.shuffle(game.viewFor(state, state.turn).targets) as [
    { hex: number; victims: number[] },
  ];
  return play(state, { type: 'robber', hex, victim: victims[0] ?? null }, random);
}

/** Now and then buys a development card, and plays whichever it can. */
function playCards(before: State, random: Random) {
  let state = before;
  if (game.viewFor(state, state.turn).canBuyCard && random.int(4) === 0) {
    state = play(state, { type: 'buy' }, random);
  }
  if (game.winners(state) || !canPlayCard(state, state.turn)) return state;
  const ready = game.viewFor(state, state.turn).held.filter(({ isNew }) => !isNew);
  for (const { card } of ready) {
    if (card === 'point' || (card === 'knight' && game.viewFor(state, 0).isGentle)) continue;
    if (card === 'plenty') {
      const [resource] = random.shuffle(RESOURCES) as [keyof Hand];
      if (state.bank[resource] < 2) continue;
      return play(state, { type: 'play', card, take: some({ [resource]: 2 }) }, random);
    }
    if (card === 'monopoly') return play(state, { type: 'play', card, resource: 'wheat' }, random);
    if (card === 'roads') {
      const free: State = { ...state, phase: { name: 'roads', left: 2, next: 'building' } };
      if (spots(free).road.length === 0) continue;
    }
    if (card === 'knight' || card === 'roads') {
      return play(state, { type: 'play', card }, random);
    }
  }
  return state;
}

/** Offers a random card for another. Whoever can pay accepts. */
function tryTrade(state: State, random: Random) {
  const [give, get] = random.shuffle(RESOURCES) as [keyof Hand, keyof Hand];
  if (!state.hands[state.turn]?.[give]) return state;
  if (state.offers.length > 0) return state;
  const terms = { give: some({ [give]: 1 }), get: some({ [get]: 1 }) };
  const other = state.hands.findIndex((hand, seat) => seat !== state.turn && hand[get] > 0);
  if (other < 0) return state;
  let next = play(state, { type: 'offer', terms }, random);
  next = reply(next, other, { type: 'accept' });
  const [offer] = next.offers;
  return offer ? play(next, { type: 'deal', offer: offer.id, seat: other, terms }, random) : next;
}

test('whole games keep to the rules all the way to a win', () => {
  let finished = 0;
  const counted: Record<string, number> = {};
  for (let seed = 0; seed < 12; seed++) {
    const random = seeded(seed);
    // Half of the games use every house rule.
    const isOn = seed % 2 === 1;
    const rules = {
      moveRoad: isOn,
      gentleStart: isOn,
      fairDice: isOn,
      protectTrailing: isOn,
      catchUp: isOn,
    };
    const pieces = { rogue: seed % 4, merchant: seed % 3 > 0, kingOfTheHill: seed % 5 > 2 };
    const chosen = { ...rules, ...pieces, fog: seed % 3, chaos: seed % 4 > 1 };
    // Every number of players takes part, on the map that fits.
    const playerCount = 2 + (seed % 7);
    const builtIn = playerCount > 4 ? 1 : ([0, 2, 3][seed % 3] as number);
    const map = playerCount > 6 ? drawn(random, 7, 7, 8, 2) : builtIn;
    const { cardsPerResource, deck: counts } = mapFrom({ map });
    const deckSize = Object.values(counts).reduce((sum, count) => sum + count, 0);
    let state = start(playerCount, seed, { ...chosen, map });
    for (let turn = 0; turn < 1500 && !game.winners(state); turn++) {
      if (state.phase.name === 'building' && random.int(4) === 0) state = tryTrade(state, random);
      state = playCards(settle(state, random), random);
      if (game.winners(state)) break;
      state = settle(state, random);
      const { token } = game.viewFor(state, state.turn).rates;
      if (state.phase.name === 'building' && (state.tokens?.[state.turn] ?? 0) >= token) {
        const get = RESOURCES.find((resource) => state.bank[resource] > 0);
        if (get) state = play(state, swap('token', get, token));
      }
      const at = spots(state);
      const choices: Move[] = [
        ...at.city.map((corner): Move => ({ type: 'city', corner })),
        ...at.settlement.map((corner): Move => ({ type: 'settlement', corner })),
      ];
      // Roads only now and then, so there are cards left for settlements.
      if (
        choices.length === 0 &&
        (['placing', 'roads'].includes(state.phase.name) || random.int(3) === 0)
      ) {
        choices.push(...at.road.map((edge): Move => ({ type: 'road', edge })));
      }
      if (choices.length === 0 && state.phase.name === 'building') {
        const { hand, rates } = game.viewFor(state, state.turn);
        const give = RESOURCES.find((r) => hand[r] >= rates[r] + 1);
        const get = RESOURCES.find((r) => hand[r] === 0 && state.bank[r] > 0);
        if (give && get) choices.push(swap(give, get, rates[give]));
      }
      for (const { from, to } of game.viewFor(state, state.turn).roadMoves) {
        choices.push(...to.map((edge): Move => ({ type: 'moveRoad', from, to: edge })));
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
        expect(held.reduce((sum, count) => sum + count, state.bank[resource])).toBe(
          cardsPerResource,
        );
      }
      const { deck, held } = state.cards as Cards;
      const inGame = deck.length + held.flat().length;
      expect(inGame).toBeLessThanOrEqual(deckSize);
      expect(state.knights?.reduce((sum, count) => sum + count, inGame)).toBeLessThanOrEqual(
        deckSize,
      );
      const { players } = game.viewFor(state, 0);
      expect(players.every(({ left }) => Object.values(left).every((n) => n >= 0))).toBe(true);
    }
    if (game.winners(state)) finished++;
    // What was counted along the way matches the board at the end.
    const stats = statsFor(state);
    for (const [seat, { roads, settlements, cities }] of stats.entries()) {
      const mine = state.buildings.filter((building) => building?.seat === seat);
      expect({ roads, settlements, cities }).toEqual({
        roads: state.roads.filter((owner) => owner === seat).length,
        settlements: mine.length,
        cities: mine.filter((building) => building?.isCity).length,
      });
    }
    const total = (id: string) => stats.reduce((sum, stat) => sum + (stat[id] as number), 0);
    expect(total('stolen')).toBe(total('robbed'));
    expect(total('trades') % 2).toBe(0);
    for (const id of ['stolen', 'trades', 'cards', 'sevens', 'knights'])
      counted[id] = (counted[id] ?? 0) + total(id);
  }
  expect(finished).toBe(12);
  expect(Object.values(counted).every((count) => count > 0)).toBe(true);
}, 30_000);

test('a match saved before stats were counted still ends with the ones it has', () => {
  const { tallies, ...older } = start();
  const next = placeOne(older);
  expect(statsFor(next)[0]).toEqual({ road: 1, knights: 0 });
  // Every stat has a name to show.
  const known = game.stats?.map(({ id }) => id).sort();
  expect(Object.keys(statsFor({ ...older, tallies })[0] ?? {}).sort()).toEqual(known);
});

test('the largest army is announced when it changes hands, not when it grows', () => {
  const knight = (army: number[], holder: number | null) => {
    const state = { ...sandbox(), knights: army, largestArmy: holder };
    (state.cards as Cards).held[0] = [{ card: 'knight', isNew: false }];
    return play(state, { type: 'play', card: 'knight' }).log;
  };
  expect(knight([1, 0], null)).toMatchObject([{ type: 'play' }]);
  expect(knight([2, 0], null)).toMatchObject([
    { type: 'play' },
    { type: 'award', award: 'army', seat: 0, from: null },
  ]);
  expect(knight([2, 3], 1)).toHaveLength(1);
  expect(knight([3, 3], 1)).toMatchObject([{ type: 'play' }, { seat: 0, from: 1 }]);
  expect(knight([3, 0], 0)).toHaveLength(1);
});

test('rolls and what blocked hexes would have given are counted, and shown at the end', () => {
  const state: State = { ...sandbox(), phase: { name: 'rolling' } };
  const hex = state.hexes.findIndex(({ token }) => token === 6);
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  state.buildings[corner] = { seat: 1, isCity: true };
  const open = play(state, { type: 'roll' }, dice(3, 3));
  expect(open.tallies?.map(({ missed }) => missed)).toEqual([0, 0]);
  const rolled = play({ ...state, robber: hex }, { type: 'roll' }, dice(3, 3));
  expect(rolled.tallies?.map(({ missed }) => missed)).toEqual([0, 2]);
  expect(rolled.rolled).toEqual([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]);
  expect(game.viewFor(rolled, 0).result).toBeNull();

  const over = { ...rolled, target: 0 };
  expect(game.viewFor(over, 1).result).toMatchObject({
    rolled: rolled.rolled,
    stats: [{ missed: 0 }, { missed: 2 }],
  });

  // A match from before this starts counting rolls, and leaves out the stat it can't know.
  const { rolled: _, tallies, ...older } = { ...state, robber: hex };
  const kept = tallies?.map(({ missed: _missed, ...tally }) => tally);
  const next = play({ ...older, tallies: kept }, { type: 'roll' }, dice(3, 3));
  expect(next.rolled?.[4]).toBe(1);
  expect(statsFor(next)[1]).not.toHaveProperty('missed');
});

test('someone watching sees no cards, and not what was stolen', () => {
  const state = sandbox();
  (state.cards as Cards).held[0] = [{ card: 'point', isNew: true }];
  state.log = [{ id: 1, type: 'robber', seat: 0, victim: 1, resource: 'ore' }];
  const view = game.viewFor(state, SPECTATOR);
  expect(cards(view.hand)).toBe(0);
  expect(view).toMatchObject({ held: [], canBuyCard: false, targets: [], merchantSpots: [] });
  expect(view.log).toMatchObject([{ resource: null }]);
  expect(Object.values(view.spots).flat()).toEqual([]);
  // The hidden point stays hidden.
  expect(view.players[0]?.points).toBe(0);
  expect(game.viewFor(state, 0).players[0]?.points).toBe(1);
});

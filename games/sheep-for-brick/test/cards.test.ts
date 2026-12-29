import {
  createRandom,
  type Options,
  playMove,
  type Random,
  readOptions,
  SPECTATOR,
} from '@vibey/engine';
import { expect, test } from 'vitest';
import type { CardPlay, Cards } from '../src/cards.ts';
import { ALL_CARDS, type Card, CUSTOM_CARDS, deckFrom, deckSize, parseDeck } from '../src/deck.ts';
import { sheepForBrick as game, type Hand, type Move, type State } from '../src/index.ts';
import { layOut, RESOURCES } from '../src/map.ts';
import { MAPS, type MapPlan } from '../src/maps.ts';
import { choiceFor } from '../src/merchant.ts';
import { hasRolled } from '../src/roll.ts';
import { randomCards } from '../src/timer.ts';

function seeded(seed: number): Random {
  let value = seed * 2654435761;
  return createRandom((max) => {
    value = (Math.imul(value ^ (value >>> 15), 2246822519) + 3266489917) >>> 0;
    return Math.floor((value / 2 ** 32) * max);
  });
}
/** These numbers first, and then repeatable randomness. */
const first = (...numbers: number[]) => {
  const left = [...numbers];
  const rest = seeded(1);
  return createRandom((max) => left.shift() ?? rest.int(max));
};
const some = (hand: Partial<Hand>): Hand => ({
  wood: 0,
  brick: 0,
  sheep: 0,
  wheat: 0,
  ore: 0,
  ...hand,
});
const size = (hand: Hand | undefined) => RESOURCES.reduce((sum, r) => sum + (hand?.[r] ?? 0), 0);
const act = (state: State, seat: number, move: Move, random = seeded(1)) =>
  playMove(game, state, seat, move, random);
const logged = (state: State, type: string) => state.log?.find((entry) => entry.type === type);

/** An empty board in the building part of seat 0's turn, who holds these cards. */
function holding(cards: Card[], chosen: Options = {}, players = 2): State {
  const state = game.setup(players, seeded(1), readOptions(game.options, chosen));
  (state.cards as Cards).held[0] = cards.map((card) => ({ card, isNew: false }));
  return {
    ...state,
    phase: { name: 'building' },
    hands: state.hands.map(() => some({ wood: 2, ore: 1 })),
  };
}
/** The first hex with a number, one of its corners, and that number. */
function numbered(state: State) {
  const hex = state.hexes.findIndex(({ token }, i) => token && i !== state.robber);
  const corner = layOut(state.hexes).corners.findIndex(({ hexes }) => hexes.includes(hex));
  const { terrain, token } = state.hexes[hex] as { terrain: keyof Hand; token: number };
  return { hex, corner, terrain, token };
}

const plan = MAPS[0].deck;
const choice = (on: string[], counts = {}) => ({ custom: true, on, counts });

test('knights and points keep their share when cards are added', () => {
  const usual = { custom: false, on: [], counts: {} };
  for (const { deck } of MAPS) expect(deckFrom(usual, deck)).toMatchObject(deck);
  const four = parseDeck(choice(['deny', 'personal', 'thief', 'demolish']));
  if (!four) throw new Error('This deck should be allowed.');
  expect(deckFrom(four, plan)).toMatchObject({ knight: 42, point: 15, roads: 2, deny: 4, spy: 0 });
  const all = { custom: true, on: [...CUSTOM_CARDS], counts: {} };
  expect(deckFrom(all, plan)).toMatchObject({ knight: 74, point: 26, personal: 4, tax: 2 });
  expect(deckSize(deckFrom(all, plan))).toBe(132);
  // Larger maps get more of each.
  const { deck: larger } = MAPS[1] as MapPlan;
  expect(deckFrom(four, larger)).toMatchObject({ deny: 6, thief: 3 });
  // Numbers set by hand stay, and off means none.
  const byHand = { ...all, counts: { knight: 3, spy: 9 } };
  expect(deckFrom(byHand, larger)).toMatchObject({ knight: 3, spy: 9 });
  expect(deckFrom({ ...byHand, custom: false }, plan)).toMatchObject({ knight: 3, spy: 0 });
});

test('a deck from a player is checked', () => {
  expect(parseDeck(choice(['spy', 'deny', 'nonsense'], { spy: 3 }))).toEqual({
    custom: true,
    on: ['deny', 'spy'],
    counts: { spy: 3 },
  });
  for (const bad of [
    null,
    {},
    { custom: 1, on: [], counts: {} },
    { custom: true, on: 'spy', counts: {} },
    choice([], { knight: -1 }),
    choice([], { knight: 1.5 }),
    choice([], { knight: 201 }),
    choice([], { knight: '3' }),
    choice([], null as never),
  ]) {
    expect(parseDeck(bad)).toBeUndefined();
  }
  const state = holding([], { deck: choice(['spy'], { spy: 5, knight: 0, point: 0 }) });
  expect(state.cards?.deck.filter((card) => card === 'spy')).toHaveLength(5);
  expect(state.cards?.deck).toHaveLength(11);
  expect(game.viewFor(state, 1).deckCounts).toMatchObject({ spy: 5, knight: 0 });
});

test('a 7 takes half the tokens of whoever has too many, apart from their cards', () => {
  const roll = (tokens: number[], chosen: Options = {}) => {
    const state = holding([], { catchUp: true, ...chosen });
    state.phase = { name: 'rolling' };
    state.hands = [some({ wood: 5 }), some({ wood: 9 })];
    return act({ ...state, tokens }, 0, { type: 'roll' }, first(2, 3));
  };
  const rolled = roll([5, 9]);
  // 5 cards and 5 tokens is no more than 7 of either.
  expect(rolled.tokens).toEqual([5, 5]);
  expect(rolled.phase).toEqual({ name: 'discarding', owed: [0, 4] });
  expect(logged(rolled, 'spoil')).toMatchObject({ seat: 1, count: 4 });
  expect(roll([7, 8]).tokens).toEqual([7, 4]);
  expect(roll([5, 9], { discardLimit: 9 }).tokens).toEqual([5, 9]);
  expect(roll([5, 9], { gentleStart: true }).tokens).toEqual([5, 9]);
});

test('a roll that was blocked gives no token', () => {
  const state = holding([], { catchUp: true });
  const { hex, corner, token } = numbered(state);
  state.buildings[corner] = { seat: 1, isCity: false };
  // Only this hex, so that nothing else pays or is blocked.
  state.hexes = state.hexes.map((other, i) => (i === hex ? other : { ...other, token: null }));
  state.phase = { name: 'rolling' };
  const shown = [Math.ceil(token / 2) - 1, Math.floor(token / 2) - 1];
  const roll = (blocked: Partial<State>) =>
    act({ ...state, ...blocked }, 0, { type: 'roll' }, first(...shown)).tokens;
  expect(roll({ robber: hex })).toEqual([1, 0]);
  expect(roll({ rogue: hex })).toEqual([1, 0]);
  const elsewhere = { ...state, buildings: state.buildings.map(() => null) };
  expect(act(elsewhere, 0, { type: 'roll' }, first(...shown)).tokens).toEqual([1, 1]);
});

test('a knight can move the Rogue, which then takes a card for the bank', () => {
  const state = holding(['knight'], { rogue: 1 });
  const { hex, corner } = numbered(state);
  state.buildings[corner] = { seat: 1, isCity: false };
  const played = act(state, 0, { type: 'play', card: 'knight' });
  expect(game.viewFor(played, 0).rogueSpots).toHaveLength(18);
  expect(game.viewFor(played, 1).rogueSpots).toEqual([]);
  const moved = act(played, 0, { type: 'rogue', hex });
  expect(moved).toMatchObject({ rogue: hex, robber: state.robber, phase: { name: 'building' } });
  expect(size(moved.hands[1])).toBe(2);
  expect(size(moved.hands[0])).toBe(3);
  expect(logged(moved, 'rogue')).toMatchObject({ seat: 0, victim: 1, isSent: true });
  // Not beside the robber, not after a 7, and not without the rule.
  const taken = { type: 'rogue', hex: state.robber as number } as const;
  expect(() => act(played, 0, taken)).toThrow("can't move the Rogue");
  expect(() => act({ ...state, phase: { name: 'robbing' } }, 0, { type: 'rogue', hex })).toThrow();
  const off = act(holding(['knight']), 0, { type: 'play', card: 'knight' });
  expect(() => act(off, 0, { type: 'rogue', hex })).toThrow("can't move the Rogue");
});

const DENY = { deck: choice(['deny']) };
/** Seat 0 plays a card while the others hold these. */
function challenged(card: Card, move: CardPlay, others: Card[][], chosen: Options = {}) {
  const state = holding([card], { ...DENY, ...chosen }, 1 + others.length);
  for (const [i, cards] of others.entries()) {
    (state.cards as Cards).held[i + 1] = cards.map((one) => ({ card: one, isNew: false }));
  }
  return { before: state, state: act(state, 0, move) };
}

test('a denied card does nothing, goes back into the deck, and was the one for this turn', () => {
  const { before, state } = challenged('knight', { type: 'play', card: 'knight' }, [
    ['deny'],
    ['point'],
  ]);
  expect(state.phase).toMatchObject({ name: 'denying', next: 'building', passed: [] });
  expect(state.knights).toEqual([0, 0, 0]);
  expect(game.countdowns?.(state)).toEqual([{ id: 'denying', seconds: 5 }]);
  expect(() => act(state, 0, { type: 'deny' })).toThrow('no card to answer');
  expect(() => act(state, 2, { type: 'deny' })).toThrow("don't have that card");
  expect(() => act(state, 0, { type: 'end' })).toThrow();

  const denied = act(state, 1, { type: 'deny' });
  expect(denied).toMatchObject({ phase: { name: 'building' }, played: true, knights: [0, 0, 0] });
  expect(denied.cards?.held.map(({ length }) => length)).toEqual([0, 0, 1]);
  expect(denied.cards?.deck).toHaveLength((before.cards?.deck.length ?? 0) + 1);
  expect(logged(denied, 'deny')).toMatchObject({ seat: 1, other: 0, card: 'knight' });
  expect(logged(denied, 'play')).toBeUndefined();
  (denied.cards as Cards).held[0] = [{ card: 'fleet', isNew: false }];
  expect(() => act(denied, 0, { type: 'play', card: 'fleet' })).toThrow('one development card');
});

test('a card happens once everyone lets it, or after the time is up', () => {
  const move = { type: 'play', card: 'monopoly', resource: 'wood' } as const;
  const { state } = challenged('monopoly', move, [['deny'], ['point'], []]);
  const one = act(state, 1, { type: 'allow' });
  expect(one.phase.name).toBe('denying');
  // Whoever has no cards could not deny it, so nobody waits for them.
  const done = act(one, 2, { type: 'allow' });
  expect(done).toMatchObject({ phase: { name: 'building' }, hands: [{ wood: 8 }, {}, {}, {}] });
  const late = game.timeUp?.(state, seeded(1));
  expect(late).toMatchObject({ phase: { name: 'building' }, hands: [{ wood: 8 }, {}, {}, {}] });
  expect(logged(late as State, 'timeout')).toBeUndefined();

  // Nobody can change their cards in the meantime, and a bad move never gets this far.
  const terms = { give: some({ wood: 1 }), get: some({ ore: 1 }) };
  expect(() => act(state, 0, { type: 'offer', terms })).toThrow('Wait');
  const nothing = { type: 'play', card: 'plenty', take: some({}) } as const;
  expect(() => challenged('plenty', nothing, [['deny']])).toThrow('Choose 2');
  // Without such cards in the deck, or without anyone to play one, there is no wait.
  expect(challenged('monopoly', move, [['point']], { deck: choice([]) }).state.phase.name).toBe(
    'building',
  );
  expect(challenged('monopoly', move, [[]]).state.phase.name).toBe('building');
  // With a turn timer, the turn waits too.
  const timed = challenged('monopoly', move, [['deny']], { turnSeconds: 60 }).state;
  expect(game.countdowns?.(timed).map(({ id }) => id)).toEqual(['turn-0', 'denying']);
});

test('a personal roll pays only its player, and never a 7', () => {
  const state = holding(['personal'], { catchUp: true, chaos: true, rogue: 3 });
  const { corner, terrain, token } = numbered(state);
  state.buildings[corner] = { seat: 0, isCity: false };
  state.buildings[
    layOut(state.hexes).corners.findIndex(
      ({ hexes }, i) => i !== corner && hexes.includes(numbered(state).hex),
    )
  ] = { seat: 1, isCity: true };
  const shown = [Math.ceil(token / 2) - 1, Math.floor(token / 2) - 1];
  const move = { type: 'play', card: 'personal' } as const;
  // A 7 first, which is rolled again.
  const rolled = act(state, 0, move, first(2, 3, ...shown));
  expect(rolled.roll).toMatchObject({ dice: shown.map((n) => n + 1), gains: [{}, some({})] });
  expect(rolled.hands[0]?.[terrain]).toBeGreaterThan(state.hands[0]?.[terrain] ?? 0);
  expect(rolled).toMatchObject({ tokens: [0, 0], phase: { name: 'building' } });
  expect(rolled.hexes).toEqual(state.hexes);
  expect(rolled.rogue).toBe(state.rogue);
  expect(logged(rolled, 'roll')).toMatchObject({ by: 'personal' });
  expect(rolled.rolled).toEqual(state.rolled);
  expect(() => act({ ...state, phase: { name: 'rolling' } }, 0, move)).toThrow('Roll the dice');
});

test('loaded dice replace the roll, for everyone', () => {
  const state: State = { ...holding(['loaded']), phase: { name: 'rolling' } };
  const { corner, token, terrain } = numbered(state);
  state.buildings[corner] = { seat: 1, isCity: false };
  const rolled = act(state, 0, { type: 'play', card: 'loaded', total: token });
  expect(rolled.phase.name).toBe('building');
  expect(rolled.hands[1]?.[terrain]).toBeGreaterThan(state.hands[1]?.[terrain] ?? 0);
  for (const total of [1, 7, 13, 2.5]) {
    expect(() => act(state, 0, { type: 'play', card: 'loaded', total })).toThrow('from 2 to 12');
  }
  const late: State = { ...state, phase: { name: 'building' } };
  expect(() => act(late, 0, { type: 'play', card: 'loaded', total: 6 })).toThrow('before you roll');
});

test('only the thief and the victim know which development card was taken', () => {
  const state = holding(['thief'], {}, 3);
  (state.cards as Cards).held[1] = [{ card: 'monopoly', isNew: false }];
  const next = act(state, 0, { type: 'play', card: 'thief', victim: 1 });
  expect(next.cards?.held).toEqual([[{ card: 'monopoly', isNew: true }], [], []]);
  const seen = (seat: number) => game.viewFor(next, seat).log.at(-1);
  for (const seat of [0, 1]) expect(seen(seat)).toMatchObject({ card: 'monopoly' });
  for (const seat of [2, SPECTATOR]) expect(seen(seat)).toMatchObject({ card: null });
  for (const victim of [0, 2, 9]) {
    expect(() => act(state, 0, { type: 'play', card: 'thief', victim })).toThrow('Choose a player');
  }
  // A stolen victory point can win.
  (state.cards as Cards).held[1] = [{ card: 'point', isNew: false }];
  const won = act({ ...state, target: 1 }, 0, { type: 'play', card: 'thief', victim: 1 });
  expect(game.winners(won)).toEqual([0]);
});

test('the Demolitionist takes the end of a road, or makes a city a settlement', () => {
  const state = holding(['demolish'], { fog: 2 });
  const { corners, edges } = layOut(state.hexes);
  // A line of three roads from a city.
  const start = corners.findIndex(({ hexes }) => hexes.length === 3);
  const line: number[] = [];
  let at = start;
  while (line.length < 3) {
    const edge = corners[at]?.edges.find((other) => !line.includes(other)) as number;
    line.push(edge);
    at = edges[edge]?.ends.find((end) => end !== at) as number;
  }
  for (const edge of line) state.roads[edge] = 1;
  state.buildings[start] = { seat: 1, isCity: true };
  expect(game.viewFor(state, 0).cardTargets).toMatchObject({ roads: [line[2]], cities: [start] });
  const smash = (piece: 'road' | 'city', place: number) =>
    act(state, 0, { type: 'play', card: 'demolish', piece, place });
  const known = (at: State) => game.viewFor(at, 0).hexes.map(({ isHidden }) => isHidden);
  const cut = smash('road', line[2] as number);
  expect(cut.roads.filter((owner) => owner === 1)).toHaveLength(2);
  // Nobody forgets what was discovered there.
  expect(known(cut)).toEqual(known(state));
  expect(smash('city', start).buildings[start]).toEqual({ seat: 1, isCity: false });
  expect(() => smash('road', line[1] as number)).toThrow("can't demolish");

  // Their own pieces are safe, and so is a city whose owner has no settlement left for it.
  const mine = structuredClone(state);
  mine.roads = mine.roads.map((owner) => (owner === null ? null : 0));
  mine.buildings[start] = { seat: 0, isCity: true };
  expect(game.viewFor(mine, 0).cardTargets).toMatchObject({ roads: [], cities: [] });
  const full = structuredClone(state);
  let left = 5;
  full.buildings = full.buildings.map((one) =>
    one || left-- <= 0 ? one : { seat: 1, isCity: false },
  );
  expect(game.viewFor(full, 0).cardTargets?.cities).toEqual([]);
});

test('a demolished road can cost the longest road', () => {
  const state = holding(['demolish']);
  const { corners, edges } = layOut(state.hexes);
  const line: number[] = [];
  const seen = [0];
  while (line.length < 5) {
    const at = seen.at(-1) as number;
    const edge = corners[at]?.edges.find(
      (other) => !edges[other]?.ends.every((end) => seen.includes(end)),
    ) as number;
    line.push(edge);
    seen.push(edges[edge]?.ends.find((end) => end !== at) as number);
  }
  for (const edge of line) state.roads[edge] = 1;
  state.longestRoad = 1;
  const cut = act(state, 0, {
    type: 'play',
    card: 'demolish',
    piece: 'road',
    place: line[4] as number,
  });
  expect(cut.longestRoad).toBeNull();
});

test('a festival pays everyone beside a hex, also before the roll', () => {
  const state: State = { ...holding(['festival'], { merchant: true }), phase: { name: 'rolling' } };
  const { hex, corner, terrain } = numbered(state);
  state.buildings[corner] = { seat: 1, isCity: true };
  const move = { type: 'play', card: 'festival', hex } as const;
  const paid = act(state, 0, move);
  expect(paid.hands[1]?.[terrain]).toBe((state.hands[1]?.[terrain] ?? 0) + 2);
  expect(paid.phase).toEqual({ name: 'rolling' });
  expect(() => act({ ...state, robber: hex }, 0, move)).toThrow('Choose a hex');
  const empty = state.hexes.findIndex(
    (_, i) => !layOut(state.hexes).corners[corner]?.hexes.includes(i),
  );
  expect(() => act(state, 0, { ...move, hex: empty })).toThrow('Choose a hex');
  // On the Merchant's hex they choose first, and then the turn goes on where it was.
  const choosing = act({ ...state, merchant: hex }, 0, move);
  expect(choosing.phase).toEqual({ name: 'choosing', owed: [0, 2], next: 'rolling' });
  const chosen = act(choosing, 1, { type: 'choose', cards: some({ ore: 2 }) });
  expect(chosen.phase).toEqual({ name: 'rolling' });
});

test('taxes come from everyone with more cards, and only they know which', () => {
  const state = holding(['tax'], {}, 4);
  state.hands = [some({ wood: 2 }), some({ ore: 3 }), some({ brick: 2 }), some({ sheep: 4 })];
  const next = act(state, 0, { type: 'play', card: 'tax' });
  expect(next.hands.map(size)).toEqual([4, 2, 2, 3]);
  expect(next.hands[0]).toEqual(some({ wood: 2, ore: 1, sheep: 1 }));
  const seen = (seat: number) => game.viewFor(next, seat).log.at(-1);
  const taken = (ore: string | null, sheep: string | null) => ({
    taken: [
      { seat: 1, resource: ore },
      { seat: 3, resource: sheep },
    ],
  });
  expect(seen(0)).toMatchObject(taken('ore', 'sheep'));
  expect(seen(1)).toMatchObject(taken('ore', null));
  expect(seen(2)).toMatchObject(taken(null, null));
  state.hands[0] = some({ wood: 9 });
  expect(() => act(state, 0, { type: 'play', card: 'tax' })).toThrow('more cards than you');
});

test('the Surveyor swaps two numbers that everyone can see', () => {
  const state = holding(['surveyor']);
  const { hex: one, token } = numbered(state);
  const other = state.hexes.findIndex((hex) => hex.token && hex.token !== token);
  const same = state.hexes.findIndex((hex, i) => hex.token === token && i !== one);
  const swap = (at: State, ...hexes: [number, number]) =>
    act(at, 0, { type: 'play', card: 'surveyor', hexes });
  const next = swap(state, one, other);
  expect(next.hexes[one]?.token).toBe(state.hexes[other]?.token);
  expect(next.hexes[other]?.token).toBe(token);
  expect(() => swap(state, one, one)).toThrow('different');
  if (same >= 0) expect(() => swap(state, one, same)).toThrow('different');
  expect(() => swap(state, one, state.robber as number)).toThrow('Choose two hexes');
  const foggy = holding(['surveyor'], { fog: 1 });
  expect(() => swap(foggy, one, other)).toThrow('Choose two hexes');
});

test('a fleet trades 2 for 1 with the bank until the turn ends', () => {
  const state = holding(['fleet']);
  const next = act(state, 0, { type: 'play', card: 'fleet' });
  expect(game.viewFor(next, 0).rates).toMatchObject({ wood: 2, ore: 2, token: 4 });
  expect(game.viewFor(next, 1).rates.wood).toBe(4);
  const terms = { give: some({ wood: 2 }), get: some({ brick: 1 }) };
  expect(act(next, 0, { type: 'trade', terms }).hands[0]).toEqual(some({ ore: 1, brick: 1 }));
  const over = act(next, 0, { type: 'end' });
  for (const seat of [0, 1]) expect(game.viewFor(over, seat).rates.wood).toBe(4);
});

test('a spy sees the cards of one player and takes one', () => {
  const state = holding(['spy'], { turnSeconds: 60 }, 3);
  const looking = act(state, 0, { type: 'play', card: 'spy', victim: 1 });
  expect(game.viewFor(looking, 0).spied).toEqual(some({ wood: 2, ore: 1 }));
  for (const seat of [1, 2, SPECTATOR]) expect(game.viewFor(looking, seat).spied).toBeNull();
  const next = act(looking, 0, { type: 'take', resource: 'ore' });
  expect(next.hands).toMatchObject([{ ore: 2 }, { ore: 0 }, { ore: 1 }]);
  expect(next.phase).toEqual({ name: 'building' });
  expect(game.viewFor(next, 2).log.at(-1)).toMatchObject({ type: 'spy', resource: null });
  expect(() => act(looking, 0, { type: 'take', resource: 'brick' })).toThrow("don't have");
  expect(() => act(state, 0, { type: 'take', resource: 'ore' })).toThrow("can't take");
  // The time to choose runs out like for any other choice.
  const late = game.timeUp?.(looking, seeded(1)) as State;
  expect([size(late.hands[0]), size(late.hands[1]), late.phase.name]).toEqual([4, 2, 'building']);
});

test('a masquerade swaps the cards, but not the tokens', () => {
  const state = { ...holding(['masquerade']), tokens: [1, 5] };
  state.hands = [some({}), some({ ore: 6 })];
  const next = act(state, 0, { type: 'play', card: 'masquerade', victim: 1 });
  expect(next.hands).toEqual([some({ ore: 6 }), some({})]);
  expect(next.tokens).toEqual([1, 5]);
});

test('nonsense about cards is not a move', () => {
  for (const input of [
    { type: 'play', card: 'deny' },
    { type: 'play', card: 'point' },
    { type: 'play', card: 'spy' },
    { type: 'play', card: 'loaded', total: 'six' },
    { type: 'play', card: 'surveyor', hexes: [1] },
    { type: 'play', card: 'demolish', piece: 'settlement', place: 1 },
    { type: 'take', resource: 'gold' },
  ]) {
    expect(game.parseMove(input)).toBeUndefined();
  }
});

/** Everything this player could do with a card, or null if it has no use now. */
function useOf(card: Card, state: State, random: Random): CardPlay | null {
  const { cardTargets: targets, hexes, bank } = game.viewFor(state, state.turn);
  if (!targets) return null;
  const pick = (from: number[]) => from[random.int(Math.max(1, from.length))];
  switch (card) {
    case 'personal':
      return state.phase.name === 'building' ? { type: 'play', card } : null;
    case 'loaded':
      return state.phase.name === 'rolling' ? { type: 'play', card, total: 8 } : null;
    case 'thief':
    case 'spy':
    case 'masquerade': {
      const victim = pick(targets[card]);
      return victim === undefined ? null : { type: 'play', card, victim };
    }
    case 'demolish': {
      const piece = targets.cities.length > 0 ? 'city' : 'road';
      const place = pick(piece === 'city' ? targets.cities : targets.roads);
      return place === undefined ? null : { type: 'play', card, piece, place };
    }
    case 'festival': {
      const hex = pick(targets.festival);
      return hex === undefined ? null : { type: 'play', card, hex };
    }
    case 'surveyor': {
      const one = pick(targets.surveyor);
      const two = targets.surveyor.find(
        (hex) => one !== undefined && hexes[hex]?.token !== hexes[one]?.token,
      );
      return one === undefined || two === undefined
        ? null
        : { type: 'play', card, hexes: [one, two] };
    }
    case 'tax':
      return targets.tax.length > 0 ? { type: 'play', card } : null;
    case 'monopoly':
      return { type: 'play', card, resource: 'wheat' };
    case 'plenty':
      return bank.ore >= 2 ? { type: 'play', card, take: some({ ore: 2 }) } : null;
    case 'fleet':
    case 'knight':
      return { type: 'play', card };
    default:
      return null;
  }
}

test('whole games with every card keep to the rules all the way to a win', () => {
  const used = new Set<string>();
  let finished = 0;
  for (let seed = 0; seed < 10; seed++) {
    const random = seeded(seed);
    const players = 2 + (seed % 4);
    const map = players > 4 ? 1 : 0;
    // Few knights and points, so that our own cards come up often.
    const deck = choice([...CUSTOM_CARDS], { knight: 6, point: 2 });
    const chosen = {
      deck,
      map,
      merchant: seed % 2 === 0,
      rogue: seed % 4,
      fog: seed % 3,
      catchUp: true,
    };
    let state = game.setup(players, random, readOptions(game.options, chosen));
    const total = deckSize(state.deckCounts ?? {});
    const { cardsPerResource } = MAPS[map] as MapPlan;
    for (let step = 0; step < 6000 && !game.winners(state); step++) {
      const { phase, turn } = state;
      const view = game.viewFor(state, turn);
      const ready = view.held.filter(({ isNew }) => !isNew).map(({ card }) => card);
      const canPlay = !state.played && (phase.name === 'rolling' || phase.name === 'building');
      const plays = canPlay ? ready.flatMap((card) => useOf(card, state, random) ?? []) : [];
      const builds: Move[] = [
        ...view.spots.city.map((corner): Move => ({ type: 'city', corner })),
        ...view.spots.settlement.map((corner): Move => ({ type: 'settlement', corner })),
        ...(phase.name !== 'building' || random.int(4) === 0 ? view.spots.road : []).map(
          (edge): Move => ({ type: 'road', edge }),
        ),
      ];
      if (phase.name === 'denying') {
        const seat = state.cards?.held.findIndex((held, i) => i !== turn && held.length > 0) ?? 1;
        const holds = state.cards?.held[seat]?.some(({ card }) => card === 'deny');
        state =
          random.int(4) === 0
            ? (game.timeUp?.(state, random) as State)
            : act(state, seat, { type: holds ? 'deny' : 'allow' }, random);
      } else if (phase.name === 'choosing') {
        const seat = game.turn?.(state)[0] as number;
        const cards = randomCards(state.bank, choiceFor(state, seat), random);
        state = act(state, seat, { type: 'choose', cards }, random);
      } else if (phase.name === 'discarding') {
        state = game.timeUp?.(state, random) as State;
      } else if (phase.name === 'spying') {
        const [resource] = RESOURCES.filter((r) => (view.spied?.[r] ?? 0) > 0);
        state = act(state, turn, { type: 'take', resource: resource ?? 'wood' }, random);
      } else if (phase.name === 'robbing') {
        const hex = view.rogueSpots[0];
        const target = view.targets[random.int(Math.max(1, view.targets.length))];
        if (hex !== undefined && random.int(2) === 0) {
          state = act(state, turn, { type: 'rogue', hex }, random);
        } else if (target) {
          const victim = target.victims[0] ?? null;
          state = act(state, turn, { type: 'robber', hex: target.hex, victim }, random);
        }
      } else if (plays.length > 0) {
        state = act(state, turn, plays[random.int(plays.length)] as Move, random);
      } else if (builds.length > 0) {
        state = act(state, turn, builds[0] as Move, random);
      } else if (view.canBuyCard) state = act(state, turn, { type: 'buy' }, random);
      else {
        const give = RESOURCES.find((r) => view.hand[r] > view.rates[r]);
        const get = RESOURCES.find((r) => view.hand[r] === 0 && state.bank[r] > 0);
        const terms = give &&
          get && { give: some({ [give]: view.rates[give] }), get: some({ [get]: 1 }) };
        if (phase.name === 'rolling') state = act(state, turn, { type: 'roll' }, random);
        else if (terms) state = act(state, turn, { type: 'trade', terms }, random);
        else state = act(state, turn, { type: 'end' }, random);
      }
      state = JSON.parse(JSON.stringify(state));
      for (const entry of state.log?.slice(-3) ?? []) {
        used.add(entry.type === 'play' ? entry.card : entry.type);
        if (entry.type === 'roll' && entry.by) used.add(entry.by);
      }
      for (const resource of RESOURCES) {
        const held = state.hands.map((hand) => hand[resource]);
        expect(Math.min(state.bank[resource], ...held)).toBeGreaterThanOrEqual(0);
        expect(held.reduce((sum, count) => sum + count, state.bank[resource])).toBe(
          cardsPerResource,
        );
      }
      expect(Math.min(...(state.tokens ?? []))).toBeGreaterThanOrEqual(0);
      const { deck: left, held } = state.cards as Cards;
      expect(left.length + held.flat().length).toBeLessThanOrEqual(total);
      const { players: seen } = game.viewFor(state, 0);
      expect(seen.every((one) => Object.values(one.left).every((n) => n >= 0))).toBe(true);
    }
    if (game.winners(state)) finished++;
  }
  expect(finished).toBe(10);
  const names: Partial<Record<Card, string>> = { surveyor: 'survey' };
  const missing = ALL_CARDS.filter(
    (card) => card !== 'point' && card !== 'roads' && !used.has(names[card] ?? card),
  );
  expect(missing).toEqual([]);
}, 30_000);

test('a knight before the roll does not bring back the roll of the last player', () => {
  const before: State = { ...holding(['knight']), phase: { name: 'rolling' } };
  expect(hasRolled(before.phase)).toBe(false);
  const robbing = act(before, 0, { type: 'play', card: 'knight' });
  expect(robbing.phase.name).toBe('robbing');
  expect(hasRolled(robbing.phase)).toBe(false);
  expect(hasRolled(act(holding(['knight']), 0, { type: 'play', card: 'knight' }).phase)).toBe(true);
});

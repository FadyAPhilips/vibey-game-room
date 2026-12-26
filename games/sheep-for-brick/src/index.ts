import { type Game, IllegalMove } from '@vibey/engine';
import { createRegularMap, type Hex, layOut, type Port, RESOURCES, type Resource } from './map.ts';
import {
  applyTradeMove,
  type Offer,
  parseTradeMove,
  type Trade,
  type TradeMove,
  waitingFor,
} from './trade.ts';

export type Hand = Record<Resource, number>;
export type Piece = 'road' | 'settlement' | 'city';

export interface Building {
  seat: number;
  isCity: boolean;
}

/**
 * Placing: the two starting settlements, each followed by a road. `settlement` is the corner just
 * built on, once the road is due. Rolling and building are the two parts of a normal turn.
 */
export type Phase =
  | { name: 'placing'; round: 1 | 2; settlement: number | null }
  | { name: 'rolling' }
  | { name: 'building' };

/** What everyone can see. */
interface Table {
  hexes: Hex[];
  ports: Port[];
  /** The hex the robber is on. */
  robber: number;
  /** By corner. */
  buildings: (Building | null)[];
  /** The seat owning the road on each edge. */
  roads: (number | null)[];
  bank: Hand;
  phase: Phase;
  turn: number;
  /** Points needed to win. */
  target: number;
  /** The latest roll, and what it gave each seat. */
  roll: { dice: [number, number]; gains: Hand[] } | null;
  /** The offer players are answering. Matches saved by version 1 have neither of these. */
  offer?: Offer | null;
  /** The latest trade between players this turn. */
  lastTrade?: Trade | null;
}

export interface State extends Table {
  hands: Hand[];
}

export type Move =
  | { type: 'settlement' | 'city'; corner: number }
  | { type: 'road'; edge: number }
  /** With the bank, at the player's best rate. */
  | { type: 'trade'; give: Resource; get: Resource }
  | { type: 'roll' | 'end' }
  | TradeMove;

export interface View extends Table {
  hand: Hand;
  /** By seat. */
  players: { cards: number; points: number; left: Record<Piece, number> }[];
  /** How many of each resource this player gives the bank for one of another. */
  rates: Hand;
  /** Everywhere this player could build right now, by corner or edge. */
  spots: Record<Piece, number[]>;
}

export const COSTS: Record<Piece, Partial<Hand>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
};
const PIECES: Record<Piece, number> = { road: 15, settlement: 5, city: 4 };
const CARDS_PER_RESOURCE = 19;

const handOf = (count: number): Hand => ({
  wood: count,
  brick: count,
  sheep: count,
  wheat: count,
  ore: count,
});

const isResource = (value: unknown): value is Resource => RESOURCES.includes(value as Resource);

const total = (hand: Hand) => RESOURCES.reduce((sum, resource) => sum + hand[resource], 0);

function piecesLeft({ buildings, roads }: Table, seat: number): Record<Piece, number> {
  const mine = buildings.filter((building) => building?.seat === seat);
  const cities = mine.filter((building) => building?.isCity).length;
  return {
    road: PIECES.road - roads.filter((owner) => owner === seat).length,
    settlement: PIECES.settlement - (mine.length - cities),
    city: PIECES.city - cities,
  };
}

function pointsOf({ buildings }: Table, seat: number) {
  return buildings.reduce(
    (sum, building) => (building?.seat === seat ? sum + (building.isCity ? 2 : 1) : sum),
    0,
  );
}

function winners(state: State) {
  return pointsOf(state, state.turn) >= state.target ? [state.turn] : null;
}

/** Everywhere this seat may build now, given the rules, their cards and their remaining pieces. */
function spotsFor(state: State, seat: number): Record<Piece, number[]> {
  const spots: Record<Piece, number[]> = { road: [], settlement: [], city: [] };
  const { phase, buildings, roads } = state;
  if (seat !== state.turn || phase.name === 'rolling' || winners(state)) return spots;

  const { corners, edges } = layOut(state.hexes);
  const isOpen = (corner: number) =>
    !buildings[corner] &&
    corners[corner]?.edges.every((edge) => edges[edge]?.ends.every((end) => !buildings[end]));
  const openCorners = corners.map((_, corner) => corner).filter(isOpen);

  if (phase.name === 'placing') {
    if (phase.settlement === null) spots.settlement = openCorners;
    else spots.road = corners[phase.settlement]?.edges.filter((e) => roads[e] === null) ?? [];
    return spots;
  }

  const left = piecesLeft(state, seat);
  const hand = state.hands[seat] as Hand;
  const canBuy = (piece: Piece) =>
    left[piece] > 0 && RESOURCES.every((r) => hand[r] >= (COSTS[piece][r] ?? 0));
  const hasRoadAt = (corner: number) => corners[corner]?.edges.some((edge) => roads[edge] === seat);
  /** Whether a road could carry on from here. An opponent's building blocks the way. */
  const reaches = (corner: number) => {
    const building = buildings[corner];
    return building ? building.seat === seat : hasRoadAt(corner);
  };

  if (canBuy('road')) {
    spots.road = edges.flatMap(({ ends }, edge) =>
      roads[edge] === null && ends.some(reaches) ? [edge] : [],
    );
  }
  if (canBuy('settlement')) spots.settlement = openCorners.filter(hasRoadAt);
  if (canBuy('city')) {
    spots.city = buildings.flatMap((building, corner) =>
      building?.seat === seat && !building.isCity ? [corner] : [],
    );
  }
  return spots;
}

/** Four of anything, or fewer with a building on the right port. */
function ratesFor(state: State, seat: number): Hand {
  const { edges } = layOut(state.hexes);
  const rates = handOf(4);
  for (const { edge, resource } of state.ports) {
    if (!edges[edge]?.ends.some((corner) => state.buildings[corner]?.seat === seat)) continue;
    if (resource) rates[resource] = 2;
    else for (const any of RESOURCES) rates[any] = Math.min(rates[any], 3);
  }
  return rates;
}

function tradeWithBank(state: State, seat: number, give: Resource, get: Resource) {
  if (state.phase.name !== 'building') throw new IllegalMove("You can't trade now.");
  if (give === get) throw new IllegalMove('Choose two different resources.');
  const rate = ratesFor(state, seat)[give];
  if ((state.hands[seat] as Hand)[give] < rate) {
    throw new IllegalMove(`You need ${rate} ${give} for that trade.`);
  }
  if (state.bank[get] === 0) throw new IllegalMove(`The bank has no ${get} left.`);
  take(state, seat, give, -rate);
  take(state, seat, get, 1);
}

/** Moves cards from the bank to a player, or back again if the count is negative. */
function take(state: State, seat: number, resource: Resource, count: number) {
  state.bank[resource] -= count;
  (state.hands[seat] as Hand)[resource] += count;
}

/** Gives everyone what a roll produces, and returns what each seat received. */
function produce(state: State, rolled: number): Hand[] {
  const { corners } = layOut(state.hexes);
  const gains = state.hands.map(() => handOf(0));
  for (const [corner, { hexes }] of corners.entries()) {
    const building = state.buildings[corner];
    if (!building) continue;
    for (const hex of hexes) {
      const { terrain, token } = state.hexes[hex] as Hex;
      if (token !== rolled || hex === state.robber || terrain === 'desert') continue;
      (gains[building.seat] as Hand)[terrain] += building.isCity ? 2 : 1;
    }
  }
  for (const resource of RESOURCES) {
    const owed = gains.filter((gain) => gain[resource] > 0);
    const isShort = owed.reduce((sum, gain) => sum + gain[resource], 0) > state.bank[resource];
    // Too few cards for everyone means nobody gets any, but a single player takes what is left.
    if (isShort)
      for (const gain of owed) gain[resource] = owed.length > 1 ? 0 : state.bank[resource];
    for (const [seat, gain] of gains.entries()) take(state, seat, resource, gain[resource]);
  }
  return gains;
}

/** Everyone places once in turn order, then again in reverse. */
function finishPlacing(state: State, round: 1 | 2) {
  const last = state.hands.length - 1;
  if (round === 2 && state.turn === 0) state.phase = { name: 'rolling' };
  else if (round === 1 && state.turn === last) {
    state.phase = { name: 'placing', round: 2, settlement: null };
  } else {
    state.turn += round === 1 ? 1 : -1;
    state.phase = { name: 'placing', round, settlement: null };
  }
}

function build(state: State, seat: number, piece: Piece, spot: number) {
  if (!spotsFor(state, seat)[piece].includes(spot)) {
    throw new IllegalMove(`You can't build a ${piece} there.`);
  }
  if (piece === 'road') state.roads[spot] = seat;
  else state.buildings[spot] = { seat, isCity: piece === 'city' };

  const { phase } = state;
  if (phase.name !== 'placing') {
    for (const resource of RESOURCES) take(state, seat, resource, -(COSTS[piece][resource] ?? 0));
  } else if (piece === 'road') finishPlacing(state, phase.round);
  else {
    phase.settlement = spot;
    if (phase.round === 1) return;
    for (const hex of layOut(state.hexes).corners[spot]?.hexes ?? []) {
      const terrain = state.hexes[hex]?.terrain;
      if (terrain && terrain !== 'desert') take(state, seat, terrain, 1);
    }
  }
}

export const sheepForBrick: Game<State, Move, View> = {
  id: 'sheep-for-brick',
  name: 'Sheep for Brick',
  description:
    'Settle an island and build your way to 10 points. Early version: no robber or development cards yet.',
  minPlayers: 2,
  maxPlayers: 4,
  version: 2,

  setup(playerCount, random) {
    const { hexes, ports } = createRegularMap(random);
    const { corners, edges } = layOut(hexes);
    return {
      hexes,
      ports,
      robber: hexes.findIndex((hex) => hex.terrain === 'desert'),
      buildings: corners.map(() => null),
      roads: edges.map(() => null),
      bank: handOf(CARDS_PER_RESOURCE),
      hands: Array.from({ length: playerCount }, () => handOf(0)),
      phase: { name: 'placing', round: 1, settlement: null },
      turn: 0,
      target: 10,
      roll: null,
      offer: null,
      lastTrade: null,
    };
  },

  active: (state) => (winners(state) ? [] : [state.turn, ...waitingFor(state)]),

  parseMove(input) {
    const { type, corner, edge, give, get } = (input ?? {}) as Record<string, unknown>;
    if (type === 'roll' || type === 'end') return { type };
    if (type === 'trade' && isResource(give) && isResource(get)) return { type, give, get };
    if (type === 'road' && typeof edge === 'number') return { type, edge };
    if ((type === 'settlement' || type === 'city') && typeof corner === 'number') {
      return { type, corner };
    }
    return parseTradeMove(input);
  },

  applyMove(before, seat, move, random) {
    const state = structuredClone(before);
    if (
      move.type === 'offer' ||
      move.type === 'reply' ||
      move.type === 'deal' ||
      move.type === 'cancel'
    ) {
      applyTradeMove(state, seat, move, random);
      return state;
    }
    // Others may only answer an offer. Doing anything else on your turn withdraws yours.
    if (seat !== state.turn) throw new IllegalMove("It isn't your turn.");
    state.offer = null;
    switch (move.type) {
      case 'roll': {
        if (state.phase.name !== 'rolling') throw new IllegalMove("You can't roll now.");
        const dice: [number, number] = [random.int(6) + 1, random.int(6) + 1];
        state.roll = { dice, gains: produce(state, dice[0] + dice[1]) };
        state.phase = { name: 'building' };
        break;
      }
      case 'end':
        if (state.phase.name !== 'building') throw new IllegalMove("You can't end your turn yet.");
        state.turn = (state.turn + 1) % state.hands.length;
        state.phase = { name: 'rolling' };
        state.lastTrade = null;
        break;
      case 'trade':
        tradeWithBank(state, seat, move.give, move.get);
        break;
      case 'road':
        build(state, seat, 'road', move.edge);
        break;
      default:
        build(state, seat, move.type, move.corner);
    }
    return state;
  },

  viewFor(state, seat) {
    const { hands, ...table } = state;
    return {
      ...table,
      hand: hands[seat] as Hand,
      players: hands.map((hand, player) => ({
        cards: total(hand),
        points: pointsOf(state, player),
        left: piecesLeft(state, player),
      })),
      rates: ratesFor(state, seat),
      spots: spotsFor(state, seat),
    };
  },

  winners,
};

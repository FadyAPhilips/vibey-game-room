import { type Game, IllegalMove } from '@vibey/engine';
import { roadLengthOf, shownPointsOf, updateLongestRoad } from './awards.ts';
import {
  applyCardMove,
  type CardMove,
  type Cards,
  canBuyCard,
  cardsIn,
  DECK_SIZE,
  type HeldCard,
  parseCardMove,
} from './cards.ts';
import { type Dice, rollDice } from './dice.ts';
import { addToLog, type LogEntry, logFor } from './log.ts';
import { createMap, type Hex, layOut, type Port, RESOURCES, type Resource } from './map.ts';
import { MAPS, mapFrom } from './maps.ts';
import { type HouseRules, houseRulesFrom, OPTIONS } from './options.ts';
import {
  countCards,
  discard,
  isGentle,
  moveRobber,
  startRobbing,
  type Target,
  targetsFor,
} from './robber.ts';
import { countdownsFor, forcedMove, randomCards } from './timer.ts';
import {
  addTokens,
  applyTradeMove,
  describeGood,
  GOODS,
  type Good,
  goodsOf,
  type Offer,
  parseHand,
  parseTradeMove,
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
 * built on, once the road is due. Rolling and building are the two parts of a normal turn, with
 * discarding and robbing between them after a 7. `owed` is how many cards each seat must discard.
 * A knight also leads to robbing, and road building to placing free roads. As both can be played
 * before rolling, `next` is the part of the turn to go back to.
 */
export type Phase =
  | { name: 'placing'; round: 1 | 2; settlement: number | null }
  | { name: 'rolling' }
  | { name: 'discarding'; owed: number[] }
  | { name: 'robbing'; next?: 'rolling' | 'building' }
  | { name: 'roads'; left: number; next: 'rolling' | 'building' }
  | { name: 'building' };

/** What everyone can see. */
interface Table {
  hexes: Hex[];
  ports: Port[];
  /** The hex the robber is on. Null while it is off the board, on a map without a desert. */
  robber: number | null;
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
  /** The offer players are answering. Older saved matches may have none of the following. */
  offer?: Offer | null;
  /** Whether a development card was played this turn. */
  played?: boolean;
  /** Knights played, by seat. */
  knights?: number[];
  /** The seats holding these, if anyone does. */
  longestRoad?: number | null;
  largestArmy?: number | null;
  /** The house rules chosen for this match. */
  rules?: HouseRules;
  /** Catch-up tokens, by seat. */
  tokens?: number[];
}

export interface State extends Table {
  hands: Hand[];
  /** Oldest first. Holds secrets, so players only get it through logFor. */
  log?: LogEntry[];
  cards?: Cards;
  /** The results still to come with fairer dice. Secret. */
  diceDeck?: Dice[];
  /** How many turns have ended. */
  turnsTaken?: number;
  /** How long a turn may last. Zero or missing without a turn timer. */
  turnSeconds?: number;
}

export type Move =
  | { type: 'settlement' | 'city'; corner: number }
  | { type: 'road'; edge: number }
  /** With the bank, at the player's best rate. */
  | { type: 'trade'; give: Good; get: Resource }
  | { type: 'roll' | 'end' }
  | { type: 'discard'; cards: Hand }
  | { type: 'robber'; hex: number; victim: number | null }
  | CardMove
  | TradeMove;

export interface PlayerView {
  cards: number;
  developmentCards: number;
  /** Victory point cards only count for their owner, until they win. */
  points: number;
  knights: number;
  roadLength: number;
  left: Record<Piece, number>;
}

export interface View extends Table {
  hand: Hand;
  /** This player's own development cards. */
  held: HeldCard[];
  /** How many development cards are left to buy, and whether this player can buy one now. */
  deckLeft: number;
  canBuyCard: boolean;
  /** By seat. */
  players: PlayerView[];
  /** How many of each this player gives the bank for one resource. */
  rates: Record<Good, number>;
  log: LogEntry[];
  /** Whether a 7 and knights still do nothing. */
  isGentle: boolean;
  /** Where this player could move the robber right now. */
  targets: Target[];
  /** Everywhere this player could build right now, by corner or edge. */
  spots: Record<Piece, number[]>;
}

export const COSTS: Record<Piece, Partial<Hand>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
};
const PIECES: Record<Piece, number> = { road: 15, settlement: 5, city: 4 };

const handOf = (count: number): Hand => ({
  wood: count,
  brick: count,
  sheep: count,
  wheat: count,
  ore: count,
});

const isResource = (value: unknown): value is Resource => RESOURCES.includes(value as Resource);

const isGood = (value: unknown): value is Good => GOODS.includes(value as Good);

function piecesLeft({ buildings, roads }: Table, seat: number): Record<Piece, number> {
  const mine = buildings.filter((building) => building?.seat === seat);
  const cities = mine.filter((building) => building?.isCity).length;
  return {
    road: PIECES.road - roads.filter((owner) => owner === seat).length,
    settlement: PIECES.settlement - (mine.length - cities),
    city: PIECES.city - cities,
  };
}

function pointsOf(state: State, seat: number) {
  const secret = state.cards?.held[seat]?.filter(({ card }) => card === 'point').length ?? 0;
  return shownPointsOf(state, seat) + secret;
}

function winners(state: State) {
  return pointsOf(state, state.turn) >= state.target ? [state.turn] : null;
}

/** Everywhere this seat may build now, given the rules, their cards and their remaining pieces. */
function spotsFor(state: State, seat: number): Record<Piece, number[]> {
  const spots: Record<Piece, number[]> = { road: [], settlement: [], city: [] };
  const { phase, buildings, roads } = state;
  if (seat !== state.turn || winners(state)) return spots;
  if (phase.name !== 'placing' && phase.name !== 'building' && phase.name !== 'roads') return spots;

  const { corners, edges } = layOut(state.hexes);
  const isOpen = (corner: number) =>
    !buildings[corner] && corners[corner]?.near.every((other) => !buildings[other]);
  const openCorners = corners.map((_, corner) => corner).filter(isOpen);

  if (phase.name === 'placing') {
    if (phase.settlement === null) spots.settlement = openCorners;
    else spots.road = corners[phase.settlement]?.edges.filter((e) => roads[e] === null) ?? [];
    return spots;
  }

  const left = piecesLeft(state, seat);
  const hand = state.hands[seat] as Hand;
  const canBuy = (piece: Piece) => {
    if (left[piece] === 0) return false;
    if (phase.name === 'roads') return piece === 'road';
    return RESOURCES.every((r) => hand[r] >= (COSTS[piece][r] ?? 0));
  };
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
function ratesFor(state: State, seat: number): Record<Good, number> {
  const { edges } = layOut(state.hexes);
  const rates = { ...handOf(4), token: 4 };
  for (const { edge, resource } of state.ports) {
    if (!edges[edge]?.ends.some((corner) => state.buildings[corner]?.seat === seat)) continue;
    if (resource) rates[resource] = 2;
    else for (const any of GOODS) rates[any] = Math.min(rates[any], 3);
  }
  return rates;
}

function tradeWithBank(state: State, seat: number, give: Good, get: Resource) {
  if (state.phase.name !== 'building') throw new IllegalMove("You can't trade now.");
  if (give === get) throw new IllegalMove('Choose two different resources.');
  const rate = ratesFor(state, seat)[give];
  if (goodsOf(state, seat)[give] < rate) {
    throw new IllegalMove(`You need ${describeGood(rate, give)} for that trade.`);
  }
  if (state.bank[get] === 0) throw new IllegalMove(`The bank has no ${get} left.`);
  if (give === 'token') addTokens(state, seat, -rate);
  else take(state, seat, give, -rate);
  take(state, seat, get, 1);
  addToLog(state, {
    type: 'bank',
    seat,
    give: { ...handOf(0), [give]: rate },
    get: { ...handOf(0), [get]: 1 },
  });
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
  addToLog(state, { type: 'build', seat, piece });

  const { phase } = state;
  if (phase.name === 'roads') {
    phase.left--;
    if (phase.left === 0 || spotsFor(state, seat).road.length === 0) {
      state.phase = { name: phase.next };
    }
  } else if (phase.name !== 'placing') {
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
  description: 'Settle an island, trade with your friends and build your way to victory.',
  minPlayers: Math.min(...MAPS.map(({ players }) => players.min)),
  maxPlayers: Math.max(...MAPS.map(({ players }) => players.max)),
  playersFor: (options) => mapFrom(options).players,
  version: 5,
  options: OPTIONS,

  setup(playerCount, random, options) {
    const plan = mapFrom(options);
    const { hexes, ports } = createMap(plan, random);
    const deserts = hexes.flatMap(({ terrain }, hex) => (terrain === 'desert' ? [hex] : []));
    const { corners, edges } = layOut(hexes);
    const state: State = {
      hexes,
      ports,
      robber: deserts.length > 0 ? (deserts[random.int(deserts.length)] as number) : null,
      buildings: corners.map(() => null),
      roads: edges.map(() => null),
      bank: handOf(plan.cardsPerResource),
      hands: Array.from({ length: playerCount }, () => handOf(0)),
      phase: { name: 'placing', round: 1, settlement: null },
      turn: 0,
      target: Number(options.target),
      roll: null,
      offer: null,
      played: false,
      log: [],
      knights: Array.from({ length: playerCount }, () => 0),
      longestRoad: null,
      largestArmy: null,
      rules: houseRulesFrom(options),
      tokens: Array.from({ length: playerCount }, () => 0),
      turnsTaken: 0,
      turnSeconds: Number(options.turnSeconds),
    };
    cardsIn(state, random, plan.deck);
    return state;
  },

  active(state) {
    if (winners(state)) return [];
    if (state.phase.name === 'discarding') {
      return state.phase.owed.flatMap((count, seat) => (count > 0 ? [seat] : []));
    }
    return [state.turn, ...waitingFor(state)];
  },

  parseMove(input) {
    const { type, corner, edge, give, get, hex, victim, cards } = (input ?? {}) as Record<
      string,
      unknown
    >;
    if (type === 'roll' || type === 'end') return { type };
    if (type === 'trade' && isGood(give) && isResource(get)) return { type, give, get };
    if (type === 'road' && typeof edge === 'number') return { type, edge };
    if ((type === 'settlement' || type === 'city') && typeof corner === 'number') {
      return { type, corner };
    }
    if (type === 'robber' && typeof hex === 'number') {
      if (victim === null || typeof victim === 'number') return { type, hex, victim };
    }
    if (type === 'discard') {
      const discarded = parseHand(cards);
      return discarded && { type, cards: discarded };
    }
    return parseTradeMove(input) ?? parseCardMove(input);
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
    if (move.type === 'discard') {
      discard(state, seat, move.cards);
      return state;
    }
    // Otherwise only the player whose turn it is may act. Anything but trading withdraws their offer.
    if (seat !== state.turn) throw new IllegalMove("It isn't your turn.");
    state.offer = null;
    switch (move.type) {
      case 'roll': {
        if (state.phase.name !== 'rolling') throw new IllegalMove("You can't roll now.");
        const dice = rollDice(state, random);
        const isSeven = dice[0] + dice[1] === 7;
        const gains = produce(state, dice[0] + dice[1]);
        state.roll = { dice, gains };
        addToLog(state, { type: 'roll', seat, dice, gains });
        if (state.rules?.catchUp && !isSeven) {
          for (const [i, gain] of gains.entries()) {
            if (countCards(gain) === 0) addTokens(state, i, 1);
          }
        }
        if (isSeven) startRobbing(state);
        else state.phase = { name: 'building' };
        break;
      }
      case 'end':
        if (state.phase.name !== 'building') throw new IllegalMove("You can't end your turn yet.");
        for (const held of state.cards?.held[seat] ?? []) held.isNew = false;
        state.turn = (state.turn + 1) % state.hands.length;
        state.turnsTaken = (state.turnsTaken ?? 0) + 1;
        state.phase = { name: 'rolling' };
        state.played = false;
        break;
      case 'buy':
      case 'play':
        applyCardMove(state, seat, move, random);
        if (state.phase.name === 'roads' && spotsFor(state, seat).road.length === 0) {
          throw new IllegalMove('You have nowhere to place a road.');
        }
        break;
      case 'robber':
        moveRobber(state, move.hex, move.victim, random);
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
    updateLongestRoad(state);
    for (const winner of winners(state) ?? []) addToLog(state, { type: 'win', seat: winner });
    return state;
  },

  viewFor(state, seat) {
    const { hands, cards } = state;
    const winner = winners(state)?.[0];
    return {
      // Named one by one, so a secret added to the state is never sent by accident.
      hexes: state.hexes,
      ports: state.ports,
      robber: state.robber,
      buildings: state.buildings,
      roads: state.roads,
      bank: state.bank,
      phase: state.phase,
      turn: state.turn,
      target: state.target,
      roll: state.roll,
      offer: state.offer ?? null,
      played: Boolean(state.played),
      longestRoad: state.longestRoad ?? null,
      largestArmy: state.largestArmy ?? null,
      rules: state.rules,
      tokens: state.tokens,
      isGentle: isGentle(state),
      held: cards?.held[seat] ?? [],
      deckLeft: cards?.deck.length ?? DECK_SIZE,
      canBuyCard: canBuyCard(state, seat),
      hand: hands[seat] as Hand,
      players: hands.map((hand, player) => ({
        cards: countCards(hand),
        developmentCards: cards?.held[player]?.length ?? 0,
        points:
          player === seat || player === winner
            ? pointsOf(state, player)
            : shownPointsOf(state, player),
        knights: state.knights?.[player] ?? 0,
        roadLength: roadLengthOf(state, player),
        left: piecesLeft(state, player),
      })),
      rates: ratesFor(state, seat),
      log: logFor(state, seat),
      targets: state.phase.name === 'robbing' && seat === state.turn ? targetsFor(state) : [],
      spots: spotsFor(state, seat),
    };
  },

  winners,
  scores: (state) => state.hands.map((_, seat) => pointsOf(state, seat)),

  countdowns: (state) => (winners(state) ? [] : countdownsFor(state)),

  timeUp(before, random) {
    let state = structuredClone(before);
    if (state.phase.name === 'discarding') {
      for (const [seat, count] of [...state.phase.owed].entries()) {
        if (count === 0) continue;
        addToLog(state, { type: 'timeout', seat });
        discard(state, seat, randomCards(state.hands[seat] as Hand, count, random));
      }
      return state;
    }
    const { turn } = state;
    const runningId = () => countdownsFor(state).at(-1)?.id;
    const id = runningId();
    if (!id) return state;
    addToLog(state, { type: 'timeout', seat: turn });
    // Only does what this countdown was for. After a late roll, the turn itself starts as usual.
    while (!winners(state) && runningId() === id) {
      const move = forcedMove(state, spotsFor(state, turn), random);
      state = sheepForBrick.applyMove(state, turn, move, random);
    }
    return state;
  },
};

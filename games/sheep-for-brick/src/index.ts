import { type CreationKind, type Game, IllegalMove } from '@vibey/engine';
import { pointsOf, roadLengthOf, shownPointsOf, updateLongestRoad } from './awards.ts';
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
import { CUSTOM_MAPS, mapFrom, PLAYERS, playersFor } from './custom.ts';
import { type Dice, rollDice } from './dice.ts';
import { exploredHexes, type SeenHex, seenHexes } from './fog.ts';
import { crown, judgeKing } from './hill.ts';
import { addToLog, type LogEntry, logFor } from './log.ts';
import {
  createMap,
  type Hex,
  layOut,
  type Port,
  RESOURCES,
  type Resource,
  shuffleTokens,
} from './map.ts';
import {
  choiceFor,
  chooseCards,
  merchantSpotsFor,
  moveMerchant,
  startChoosing,
} from './merchant.ts';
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
import { moveRogue } from './rogue.ts';
import { countMissed, newTally, STATS, statsFor, type Tally } from './stats.ts';
import { addTime, countdownsFor, forcedMove, randomCards } from './timer.ts';
import {
  addTokens,
  applyTradeMove,
  canPay,
  GOODS,
  type Good,
  goodsOf,
  isBankTrade,
  type Offer,
  offersFor,
  parseHand,
  parseTerms,
  parseTradeMove,
  type SeenOffer,
  type Terms,
  type TradeMove,
  updateOffers,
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
 * before rolling, `next` is the part of the turn to go back to. Choosing follows a roll that pays on
 * the Merchant's hex, where `owed` is how many cards each seat may choose.
 */
export type Phase =
  | { name: 'placing'; round: 1 | 2; settlement: number | null }
  | { name: 'rolling' }
  | { name: 'discarding'; owed: number[] }
  | { name: 'choosing'; owed: number[] }
  | { name: 'robbing'; next?: 'rolling' | 'building' }
  | { name: 'roads'; left: number; next: 'rolling' | 'building' }
  | { name: 'building' };

/** What everyone can see. */
interface Table {
  hexes: Hex[];
  ports: Port[];
  /** The hex the robber is on. Null while it is off the board, without a desert or in full fog. */
  robber: number | null;
  /** The hexes of the pieces some house rules add. Missing or null while they are off the board. */
  rogue?: number | null;
  merchant?: number | null;
  /** By corner. */
  buildings: (Building | null)[];
  /** The seat owning the road on each edge. */
  roads: (number | null)[];
  bank: Hand;
  phase: Phase;
  turn: number;
  /** Points needed to win. */
  target: number;
  /**
   * The latest roll, what it gave each seat, and the hexes with that number at the time, with those
   * that were blocked. Older saved matches don't have the hexes.
   */
  roll: { dice: [number, number]; gains: Hand[]; hexes?: number[]; blocked?: number[] } | null;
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
  /** With king of the hill, the seat that reached the target and must now stay ahead. */
  king?: number | null;
}

export interface State extends Table {
  hands: Hand[];
  /** What the player whose turn it is offers the others. */
  offers: Offer[];
  /** By seat, the players they don't trade with. */
  blocked?: number[][];
  /** Oldest first. Holds secrets, so players only get it through logFor. */
  log?: LogEntry[];
  cards?: Cards;
  /** What each seat did, for their profile. Older saved matches don't have them. */
  tallies?: Tally[];
  /** How often each total from 2 to 12 was rolled. Older matches start counting when they go on. */
  rolled?: number[];
  /** The results still to come with fairer dice. Secret. */
  diceDeck?: Dice[];
  /** How many turns have ended. */
  turnsTaken?: number;
  /** Who won, with king of the hill. Otherwise it follows from the points. */
  winner?: number;
  /** How long a turn may last. Zero or missing without a turn timer. */
  turnSeconds?: number;
  /** What this turn's actions have added to its time so far. */
  bonusSeconds?: number;
}

export type Move =
  | { type: 'settlement' | 'city'; corner: number }
  | { type: 'road'; edge: number }
  /** With the bank, at the player's best rate. */
  | { type: 'trade'; terms: Terms }
  | { type: 'roll' | 'end' }
  | { type: 'discard'; cards: Hand }
  | { type: 'robber'; hex: number; victim: number | null }
  | { type: 'merchant'; hex: number }
  /** What to take from the Merchant's hex. */
  | { type: 'choose'; cards: Hand }
  | CardMove
  | TradeMove;

export interface PlayerView {
  cards: number;
  developmentCards: number;
  /** Victory point cards only count for their owner, until they win. */
  points: number;
  /** What everyone else sees, which is less for someone with victory point cards. */
  shownPoints: number;
  knights: number;
  roadLength: number;
  left: Record<Piece, number>;
}

export interface View extends Omit<Table, 'hexes'> {
  hexes: SeenHex[];
  hand: Hand;
  /** This player's own development cards. */
  held: HeldCard[];
  /** How many development cards are left to buy, and whether this player can buy one now. */
  deckLeft: number;
  canBuyCard: boolean;
  /** By seat. */
  players: PlayerView[];
  offers: SeenOffer[];
  /** The players that this player blocked. */
  blocked: number[];
  /** How many of each this player gives the bank for one resource. */
  rates: Record<Good, number>;
  log: LogEntry[];
  /** How the match went, once it is over. */
  result: { rolled: number[] | null; stats: Record<string, number>[] } | null;
  /** Whether a 7 and knights still do nothing. */
  isGentle: boolean;
  /** Where this player could move the robber right now. */
  targets: Target[];
  /** Where this player could move the Merchant instead. */
  merchantSpots: number[];
  /** Everywhere this player could build right now, by corner or edge. */
  spots: Record<Piece, number[]>;
}

export const COSTS: Record<Piece, Partial<Hand>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
};
/** From 2 to 12. */
const TOTALS = 11;
const PIECES: Record<Piece, number> = { road: 15, settlement: 5, city: 4 };

const handOf = (count: number): Hand => ({
  wood: count,
  brick: count,
  sheep: count,
  wheat: count,
  ore: count,
});

function piecesLeft({ buildings, roads }: Table, seat: number): Record<Piece, number> {
  const mine = buildings.filter((building) => building?.seat === seat);
  const cities = mine.filter((building) => building?.isCity).length;
  return {
    road: PIECES.road - roads.filter((owner) => owner === seat).length,
    settlement: PIECES.settlement - (mine.length - cities),
    city: PIECES.city - cities,
  };
}

function winners(state: State) {
  if (state.rules?.kingOfTheHill) return state.winner === undefined ? null : [state.winner];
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

function tradeWithBank(state: State, seat: number, terms: Terms) {
  if (state.phase.name !== 'building') throw new IllegalMove("You can't trade now.");
  const { give, get } = terms;
  if (!canPay(goodsOf(state, seat), give)) throw new IllegalMove("You don't have those cards.");
  if (!isBankTrade(terms, ratesFor(state, seat))) {
    throw new IllegalMove("The bank doesn't make that trade.");
  }
  if (!canPay(state.bank, get)) throw new IllegalMove("The bank doesn't have those.");
  for (const resource of RESOURCES) take(state, seat, resource, get[resource] - give[resource]);
  addTokens(state, seat, -(give.token ?? 0));
  addToLog(state, { type: 'bank', seat, give, get });
}

/** Moves cards from the bank to a player, or back again if the count is negative. */
function take(state: State, seat: number, resource: Resource, count: number) {
  state.bank[resource] -= count;
  (state.hands[seat] as Hand)[resource] += count;
}

/**
 * Gives everyone what a roll produces, and returns what each seat received. `choices` is how many
 * cards each seat may still choose from the Merchant's hex.
 */
function produce(state: State, rolled: number): { gains: Hand[]; choices: number[] } {
  const { corners } = layOut(state.hexes);
  const gains = state.hands.map(() => handOf(0));
  const choices = state.hands.map(() => 0);
  const missed = state.hands.map(() => 0);
  for (const [corner, { hexes }] of corners.entries()) {
    const building = state.buildings[corner];
    if (!building) continue;
    for (const hex of hexes) {
      const { terrain, token } = state.hexes[hex] as Hex;
      if (token !== rolled || terrain === 'desert') continue;
      const count = building.isCity ? 2 : 1;
      if (isBlocked(state, hex)) missed[building.seat] = (missed[building.seat] ?? 0) + count;
      else if (hex === state.merchant)
        choices[building.seat] = (choices[building.seat] ?? 0) + count;
      else (gains[building.seat] as Hand)[terrain] += count;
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
  countMissed(state, missed);
  return { gains, choices };
}

const isBlocked = ({ robber, rogue }: State, hex: number) => hex === robber || hex === rogue;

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

function logExplored(before: State, state: State, seat: number) {
  const known = exploredHexes(before);
  const found = [...exploredHexes(state)].filter((hex) => !known.has(hex));
  if (found.length === 0) return;
  const hexes = found.map((hex) => {
    const { terrain, token } = state.hexes[hex] as Hex;
    return { terrain, token };
  });
  addToLog(state, { type: 'explore', seat, hexes });
}

export const sheepForBrick: Game<State, Move, View> = {
  id: 'sheep-for-brick',
  name: 'Sheep for Brick',
  description: 'Settle an island, trade with your friends and build your way to victory.',
  minPlayers: PLAYERS.min,
  maxPlayers: PLAYERS.max,
  playersFor,
  spectators: true,
  version: 11,

  upgrade(old) {
    // There was one offer at a time.
    const { offer, ...state } = old as State & { offer?: Offer | null };
    return { ...state, offers: state.offers ?? (offer ? [offer] : []) };
  },

  options: OPTIONS,
  creations: CUSTOM_MAPS as CreationKind,
  stats: [...STATS],

  setup(playerCount, random, options) {
    const plan = mapFrom(options);
    const { hexes, ports } = createMap(plan, random);
    const deserts = hexes.flatMap(({ terrain }, hex) => (terrain === 'desert' ? [hex] : []));
    const { corners, edges } = layOut(hexes);
    const rules = houseRulesFrom(options);
    // In full fog, a piece standing there would give away where a desert is.
    const start = () =>
      deserts.length > 0 && rules.fog !== 'full'
        ? (deserts[random.int(deserts.length)] as number)
        : null;
    const state: State = {
      hexes,
      ports,
      robber: start(),
      merchant: rules.merchant ? start() : null,
      buildings: corners.map(() => null),
      roads: edges.map(() => null),
      bank: handOf(plan.cardsPerResource),
      hands: Array.from({ length: playerCount }, () => handOf(0)),
      phase: { name: 'placing', round: 1, settlement: null },
      turn: 0,
      target: Number(options.target),
      roll: null,
      offers: [],
      played: false,
      log: [],
      knights: Array.from({ length: playerCount }, () => 0),
      longestRoad: null,
      largestArmy: null,
      rules,
      tokens: Array.from({ length: playerCount }, () => 0),
      turnsTaken: 0,
      tallies: Array.from({ length: playerCount }, newTally),
      rolled: Array(TOTALS).fill(0),
      turnSeconds: Number(options.turnSeconds),
      bonusSeconds: 0,
    };
    cardsIn(state, random, plan.deck);
    return state;
  },

  // Anyone can answer offers and block someone, whoever's turn it is.
  active: (state) => (winners(state) ? [] : [...state.hands.keys()]),

  turn(state) {
    if (state.phase.name === 'choosing') {
      return state.hands.flatMap((_, seat) => (choiceFor(state, seat) > 0 ? [seat] : []));
    }
    if (state.phase.name === 'discarding') {
      return state.phase.owed.flatMap((count, seat) => (count > 0 ? [seat] : []));
    }
    return [state.turn];
  },

  parseMove(input) {
    const { type, corner, edge, hex, victim, cards } = (input ?? {}) as Record<string, unknown>;
    if (type === 'roll' || type === 'end') return { type };
    if (type === 'trade') {
      const terms = parseTerms((input as { terms?: unknown }).terms);
      return terms && { type, terms };
    }
    if (type === 'road' && typeof edge === 'number') return { type, edge };
    if ((type === 'settlement' || type === 'city') && typeof corner === 'number') {
      return { type, corner };
    }
    if (type === 'robber' && typeof hex === 'number') {
      if (victim === null || typeof victim === 'number') return { type, hex, victim };
    }
    if (type === 'merchant' && typeof hex === 'number') return { type, hex };
    if (type === 'discard' || type === 'choose') {
      const chosen = parseHand(cards);
      return chosen && { type, cards: chosen };
    }
    return parseTradeMove(input) ?? parseCardMove(input);
  },

  applyMove(before, seat, move, random) {
    const state = structuredClone(before);
    if (
      move.type === 'offer' ||
      move.type === 'reply' ||
      move.type === 'deal' ||
      move.type === 'cancel' ||
      move.type === 'block'
    ) {
      if (applyTradeMove(state, seat, move, random)) addTime(state, 'trade');
      updateOffers(state);
      return state;
    }
    if (move.type === 'discard') {
      discard(state, seat, move.cards);
      return state;
    }
    if (move.type === 'choose') {
      chooseCards(state, seat, move.cards);
      return state;
    }
    // Otherwise only the player whose turn it is may act.
    if (seat !== state.turn) throw new IllegalMove("It isn't your turn.");
    switch (move.type) {
      case 'roll': {
        if (state.phase.name !== 'rolling') throw new IllegalMove("You can't roll now.");
        const dice = rollDice(state, random);
        const isSeven = dice[0] + dice[1] === 7;
        const rolled = dice[0] + dice[1];
        state.rolled ??= Array(TOTALS).fill(0);
        state.rolled[rolled - 2] = (state.rolled[rolled - 2] ?? 0) + 1;
        const { gains, choices } = produce(state, rolled);
        const matching = state.hexes.flatMap(({ token }, hex) => (token === rolled ? [hex] : []));
        const blocked = matching.filter((hex) => isBlocked(state, hex));
        state.roll = { dice, gains, hexes: matching, blocked };
        const hasChoices = choices.some((count) => count > 0);
        addToLog(state, { type: 'roll', seat, dice, gains, ...(hasChoices && { choices }) });
        if (state.rules?.catchUp && !isSeven) {
          for (const [i, gain] of gains.entries()) {
            if (countCards(gain) === 0 && !choices[i]) addTokens(state, i, 1);
          }
        }
        if (state.rules?.chaos) {
          state.hexes = shuffleTokens(state.hexes, random);
          addToLog(state, { type: 'chaos', seat });
        }
        // Before anyone counts their cards for discarding.
        const pace = state.rules?.rogue;
        if (pace === 'roll' || (pace === 'seven' && isSeven)) moveRogue(state, random);
        if (isSeven) startRobbing(state);
        else startChoosing(state, choices);
        break;
      }
      case 'end':
        if (state.phase.name !== 'building') throw new IllegalMove("You can't end your turn yet.");
        for (const held of state.cards?.held[seat] ?? []) held.isNew = false;
        state.turn = (state.turn + 1) % state.hands.length;
        state.turnsTaken = (state.turnsTaken ?? 0) + 1;
        state.phase = { name: 'rolling' };
        state.played = false;
        state.offers = [];
        state.bonusSeconds = 0;
        judgeKing(state);
        if (
          state.rules?.rogue === 'round' &&
          state.turnsTaken % state.hands.length === 0 &&
          !winners(state)
        ) {
          moveRogue(state, random);
        }
        break;
      case 'buy':
      case 'play':
        applyCardMove(state, seat, move, random);
        addTime(state, move.type === 'buy' ? 'buy' : 'card');
        if (state.phase.name === 'roads' && spotsFor(state, seat).road.length === 0) {
          throw new IllegalMove('You have nowhere to place a road.');
        }
        break;
      case 'robber':
        moveRobber(state, move.hex, move.victim, random);
        break;
      case 'merchant':
        moveMerchant(state, move.hex);
        break;
      case 'trade':
        tradeWithBank(state, seat, move.terms);
        addTime(state, 'trade');
        break;
      case 'road':
        build(state, seat, 'road', move.edge);
        break;
      default:
        build(state, seat, move.type, move.corner);
    }
    // Not for starting pieces, or for free roads, whose card already gave more time.
    const isPiece = move.type === 'road' || move.type === 'settlement' || move.type === 'city';
    if (isPiece && before.phase.name === 'building') addTime(state, 'build');
    if (state.rules?.fog) logExplored(before, state, seat);
    updateLongestRoad(state);
    if (state.rules?.kingOfTheHill && !winners(state)) crown(state);
    updateOffers(state);
    if (winners(state)) state.offers = [];
    for (const winner of winners(state) ?? []) addToLog(state, { type: 'win', seat: winner });
    return state;
  },

  viewFor(state, seat) {
    const { hands, cards } = state;
    const winner = winners(state)?.[0];
    const seen = seenHexes(state, winner !== undefined);
    const { roll } = state;
    return {
      // Named one by one, so a secret added to the state is never sent by accident.
      hexes: seen,
      ports: state.ports,
      robber: state.robber,
      rogue: state.rogue ?? null,
      merchant: state.merchant ?? null,
      buildings: state.buildings,
      roads: state.roads,
      bank: state.bank,
      phase: state.phase,
      turn: state.turn,
      target: state.target,
      // A hidden hex with this number stays a secret.
      roll: roll && {
        ...roll,
        hexes: roll.hexes?.filter((hex) => !seen[hex]?.isHidden),
        blocked: roll.blocked?.filter((hex) => !seen[hex]?.isHidden),
      },
      offers: offersFor(state, seat),
      blocked: state.blocked?.[seat] ?? [],
      played: Boolean(state.played),
      longestRoad: state.longestRoad ?? null,
      largestArmy: state.largestArmy ?? null,
      rules: state.rules,
      tokens: state.tokens,
      king: state.king ?? null,
      isGentle: isGentle(state),
      held: cards?.held[seat] ?? [],
      deckLeft: cards?.deck.length ?? DECK_SIZE,
      canBuyCard: canBuyCard(state, seat),
      // Someone watching has none.
      hand: hands[seat] ?? handOf(0),
      players: hands.map((hand, player) => {
        const isRevealed = player === winner || player === state.king;
        const points = pointsOf(state, player);
        const shownPoints = isRevealed ? points : shownPointsOf(state, player);
        return {
          cards: countCards(hand),
          developmentCards: cards?.held[player]?.length ?? 0,
          points: player === seat ? points : shownPoints,
          shownPoints,
          knights: state.knights?.[player] ?? 0,
          roadLength: roadLengthOf(state, player),
          left: piecesLeft(state, player),
        };
      }),
      rates: ratesFor(state, seat),
      log: logFor(state, seat),
      result:
        winner === undefined ? null : { rolled: state.rolled ?? null, stats: statsFor(state) },
      targets: state.phase.name === 'robbing' && seat === state.turn ? targetsFor(state) : [],
      merchantSpots: seat === state.turn ? merchantSpotsFor(state) : [],
      spots: spotsFor(state, seat),
    };
  },

  winners,
  scores: (state) => state.hands.map((_, seat) => pointsOf(state, seat)),
  statsFor,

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
    if (state.phase.name === 'choosing') {
      for (const seat of state.hands.keys()) {
        const count = choiceFor(state, seat);
        if (count === 0) continue;
        addToLog(state, { type: 'timeout', seat });
        chooseCards(state, seat, randomCards(state.bank, count, random));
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

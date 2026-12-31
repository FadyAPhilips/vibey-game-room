import { type CreationKind, type Game, IllegalMove } from '@vibey/engine';
import { pointsOf, roadLengthOf, shownPointsOf, updateLongestRoad } from './awards.ts';
import {
  answerPlay,
  applyCardMove,
  type CardMove,
  type CardPlay,
  type Cards,
  canBuyCard,
  cardsIn,
  DECK_SIZE,
  finishPlay,
  type HeldCard,
  parseCardMove,
} from './cards.ts';
import { CUSTOM_MAPS, mapFrom, mapPlayed, PLAYERS, playersFor } from './custom.ts';
import { type Card, type DeckChoice, deckFrom } from './deck.ts';
import { type Dice, rollDice } from './dice.ts';
import { exploredHexes, type SeenHex, seenHexes } from './fog.ts';
import { crown, judgeKing } from './hill.ts';
import { addToLog, type LogEntry, logFor } from './log.ts';
import { type Hex, layOut, type Port, RESOURCES, type Resource } from './map.ts';
import type { MapPlan } from './maps.ts';
import { choiceFor, chooseCards, merchantSpotsFor, moveMerchant } from './merchant.ts';
import {
  finishPlacing,
  layTable,
  moveRoad,
  orderOf,
  type RoadMove,
  roadMovesFor,
  seatAfter,
  startPlacing,
  startVoting,
  vote,
} from './opening.ts';
import { type HouseRules, houseRulesFrom, OPTIONS } from './options.ts';
import { type CardTargets, cardTargets } from './plays.ts';
import { countCards, discard, isGentle, moveRobber, type Target, targetsFor } from './robber.ts';
import { moveRogue, rogueSpotsFor, sendRogue } from './rogue.ts';
import { roll, TOTALS } from './roll.ts';
import { newTally, STATS, statsFor, type Tally } from './stats.ts';
import { handOf, piecesLeft, take } from './stock.ts';
import { addTime, countdownsFor, forcedMove, randomCards } from './timer.ts';
import {
  addTokens,
  applyTradeMove,
  canPay,
  GOODS,
  type Good,
  type Goods,
  goodsOf,
  heldByOthers,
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

/** The parts of a turn in which a development card can be played. */
export type Step = 'rolling' | 'building';

export interface Building {
  seat: number;
  isCity: boolean;
}

/**
 * Voting: whether to keep the map, if the host chose that. `votes` is whether each seat wants a new
 * one. Placing: the two starting settlements, each followed by a road. `settlement` is the corner just
 * built on, once the road is due. Moving: with that house rule, moving a starting road. Rolling and building are the two parts of a normal turn, with
 * discarding and robbing between them after a 7. `owed` is how many cards each seat must discard.
 * A knight also leads to robbing, and road building to placing free roads. As both can be played
 * before rolling, `next` is the part of the turn to go back to. Choosing follows a roll that pays on
 * the Merchant's hex, where `owed` is how many cards each seat may choose. Denying is the moment in
 * which the others can cancel a card, if such cards are in the deck: `passed` are those who let it
 * happen. Spying is choosing one of the cards of the victim.
 */
export type Phase =
  | { name: 'voting'; round: number; votes: (boolean | null)[] }
  | { name: 'placing'; round: 1 | 2; settlement: number | null }
  | { name: 'moving' }
  | { name: 'rolling' }
  | { name: 'discarding'; owed: number[] }
  | { name: 'choosing'; owed: number[]; next?: Step }
  | { name: 'robbing'; next?: Step }
  | { name: 'roads'; left: number; next: Step }
  | { name: 'denying'; move: CardPlay; next: Step; passed: number[] }
  | { name: 'spying'; victim: number; next: Step }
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
  /** The seats in the order they play. Missing when that is the order of the seats. */
  order?: number[];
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
  /** How many of each development card the deck started with. Older matches don't say. */
  deckCounts?: Record<Card, number>;
  /** Whether this turn's player has a Merchant Fleet, for better trades with the bank. */
  fleet?: boolean;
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
  /** Hexes that stay clear of fog although what stood there was demolished. */
  explored?: number[];
  /** The results still to come with fairer dice. Secret. */
  diceDeck?: Dice[];
  /** How many turns have ended. */
  turnsTaken?: number;
  /** What the map is made from, only while there can be a new one. */
  plan?: MapPlan;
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
  /** Whether to have a new map. */
  | { type: 'vote'; again: boolean }
  | { type: 'moveRoad'; from: number; to: number }
  /** Moves no road. */
  | { type: 'keep' }
  | { type: 'discard'; cards: Hand }
  | { type: 'robber'; hex: number; victim: number | null }
  | { type: 'merchant' | 'rogue'; hex: number }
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
  /** The same for the Rogue. */
  rogueSpots: number[];
  /** What this player could use our own development cards on. Null when it isn't their turn. */
  cardTargets: CardTargets | null;
  /** The cards of the player they are spying on. */
  spied: Hand | null;
  /** The starting roads this player could move, and where to. */
  roadMoves: RoadMove[];
  /** What the others hold all together. Anyone can work that out from what the bank has left. */
  others: Goods;
  /** Everywhere this player could build right now, by corner or edge. */
  spots: Record<Piece, number[]>;
}

export const COSTS: Record<Piece, Partial<Hand>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
};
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
  if (state.fleet && seat === state.turn) for (const resource of RESOURCES) rates[resource] = 2;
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

/** What can follow from any move, once it is done. */
function settle(before: State, state: State, seat: number) {
  if (state.rules?.fog) logExplored(before, state, seat);
  updateLongestRoad(state);
  if (state.rules?.kingOfTheHill && !winners(state)) crown(state);
  updateOffers(state);
  if (winners(state)) state.offers = [];
  for (const winner of winners(state) ?? []) addToLog(state, { type: 'win', seat: winner });
  return state;
}

export const sheepForBrick: Game<State, Move, View> = {
  id: 'sheep-for-brick',
  name: 'Sheep for Brick',
  description: 'Settle an island, trade with your friends and build your way to victory.',
  minPlayers: PLAYERS.min,
  maxPlayers: PLAYERS.max,
  playersFor,
  spectators: true,
  version: 13,

  upgrade(old) {
    // There was one offer at a time.
    const { offer, ...state } = old as State & { offer?: Offer | null };
    return { ...state, offers: state.offers ?? (offer ? [offer] : []) };
  },

  options: OPTIONS,
  creations: CUSTOM_MAPS as CreationKind,
  creationFrom: (state, options) => mapPlayed(state, playersFor(options)),
  stats: [...STATS],

  setup(playerCount, random, options) {
    const plan = mapFrom(options);
    const rules = houseRulesFrom(options);
    const state: State = {
      ...layTable(plan, rules, random),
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
    state.deckCounts = deckFrom(options.deck as unknown as DeckChoice, plan.deck);
    cardsIn(state, random, state.deckCounts);
    if (options.mapVote === true) startVoting(state, plan);
    return state;
  },

  // Anyone can answer offers and block someone, whoever's turn it is.
  active: (state) => (winners(state) ? [] : [...state.hands.keys()]),

  turn(state) {
    if (state.phase.name === 'voting') {
      return state.phase.votes.flatMap((choice, seat) => (choice === null ? [seat] : []));
    }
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
    if (type === 'roll' || type === 'end' || type === 'keep') return { type };
    if (type === 'vote') {
      const { again } = input as { again?: unknown };
      return typeof again === 'boolean' ? { type, again } : undefined;
    }
    if (type === 'moveRoad') {
      const { from, to } = input as { from?: unknown; to?: unknown };
      return typeof from === 'number' && typeof to === 'number' ? { type, from, to } : undefined;
    }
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
    if ((type === 'merchant' || type === 'rogue') && typeof hex === 'number') return { type, hex };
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
      const { name } = state.phase;
      if (move.type !== 'block' && (name === 'denying' || name === 'spying')) {
        throw new IllegalMove('Wait until the development card is dealt with.');
      }
      if (applyTradeMove(state, seat, move, random)) addTime(state, 'trade');
      updateOffers(state);
      return state;
    }
    if (move.type === 'vote') {
      vote(state, seat, move.again, random);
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
    if (move.type === 'deny' || move.type === 'allow') {
      answerPlay(state, seat, move.type, random);
      return settle(before, state, state.turn);
    }
    // Otherwise only the player whose turn it is may act.
    if (seat !== state.turn) throw new IllegalMove("It isn't your turn.");
    switch (move.type) {
      case 'roll':
        if (state.phase.name !== 'rolling') throw new IllegalMove("You can't roll now.");
        roll(state, rollDice(state, random), random);
        break;
      case 'end':
        if (state.phase.name !== 'building') throw new IllegalMove("You can't end your turn yet.");
        for (const held of state.cards?.held[seat] ?? []) held.isNew = false;
        state.turn = seatAfter(state, seat);
        state.turnsTaken = (state.turnsTaken ?? 0) + 1;
        state.phase = { name: 'rolling' };
        state.played = false;
        state.offers = [];
        state.bonusSeconds = 0;
        state.fleet = false;
        judgeKing(state);
        if (
          state.rules?.rogue === 'round' &&
          state.turnsTaken % state.hands.length === 0 &&
          !winners(state)
        ) {
          moveRogue(state, random);
        }
        break;
      case 'take':
        applyCardMove(state, seat, move, random);
        break;
      case 'buy':
      case 'play':
        if (move.type === 'play' && move.card === 'roads') {
          const placing: State = { ...state, phase: { name: 'roads', left: 2, next: 'building' } };
          if (spotsFor(placing, seat).road.length === 0) {
            throw new IllegalMove('You have nowhere to place a road.');
          }
        }
        applyCardMove(state, seat, move, random);
        addTime(state, move.type === 'buy' ? 'buy' : 'card');
        break;
      case 'moveRoad':
        moveRoad(state, move);
        break;
      case 'keep':
        moveRoad(state, null);
        break;
      case 'robber':
        moveRobber(state, move.hex, move.victim, random);
        break;
      case 'merchant':
        moveMerchant(state, move.hex);
        break;
      case 'rogue':
        sendRogue(state, move.hex, random);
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
    return settle(before, state, seat);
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
      order: orderOf(state),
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
      deckCounts: state.deckCounts,
      fleet: state.fleet ?? false,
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
      rogueSpots: seat === state.turn ? rogueSpotsFor(state) : [],
      cardTargets: seat === state.turn ? cardTargets(state) : null,
      spied:
        state.phase.name === 'spying' && seat === state.turn
          ? (hands[state.phase.victim] ?? null)
          : null,
      roadMoves: seat === state.turn ? roadMovesFor(state) : [],
      others: heldByOthers(state, seat),
      spots: spotsFor(state, seat),
    };
  },

  winners,
  scores: (state) => state.hands.map((_, seat) => pointsOf(state, seat)),
  statsFor,

  countdowns: (state) => (winners(state) ? [] : countdownsFor(state)),

  timeUp(before, random) {
    let state = structuredClone(before);
    if (state.phase.name === 'voting') {
      // Nobody has to vote. There was no majority for a new map.
      startPlacing(state);
      return state;
    }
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
    if (state.phase.name === 'denying') {
      finishPlay(state, random);
      return settle(before, state, state.turn);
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

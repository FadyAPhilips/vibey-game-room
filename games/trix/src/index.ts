import { type Game, IllegalMove, type Random } from '@vibey/engine';
import {
  ACE,
  type Card,
  cardOf,
  DECK,
  JACK,
  KING_OF_HEARTS,
  LOWEST,
  QUEEN,
  rankOf,
  type Suit,
  suitOf,
} from './cards.ts';
import {
  CONTRACTS,
  type Contract,
  canCombine,
  penaltyOf,
  TRICK_POINTS,
  TRIX_POINTS,
} from './contracts.ts';
import { OPTIONS } from './options.ts';

export const PLAYERS = 4;
/** Everyone owns one. */
export const KINGDOMS = PLAYERS;
const HAND_SIZE = 13;
const BREAK_SECONDS = 30;
/** Choosing a contract needs a good look at your cards. */
const LEAST_CHOOSING_SECONDS = 30;
/** Enough for the game log to hold a whole deal. All of it is saved and sent after every move. */
const NEWS_KEPT = 80;

export interface Played {
  seat: number;
  card: Card;
}

/** The lowest and highest card on the table, or null until the jack is played. */
export type Columns = Record<Suit, { low: number; high: number } | null>;

export interface Deal {
  kingdom: number;
  owner: number;
  contracts: Contract[];
  /** By seat. */
  points: number[];
}

export type News = { id: number } & NewsItem;
type NewsItem =
  | { type: 'deal'; seat: number; kingdom: number }
  | { type: 'announce'; seat: number; contracts: Contract[] }
  | { type: 'play'; seat: number; card: Card }
  | { type: 'pass'; seat: number }
  | { type: 'trick'; seat: number; points: number }
  | { type: 'out'; seat: number; points: number }
  | { type: 'timeout'; seat: number };

/** What profiles add up. */
interface Tally {
  kings: number;
  queens: number;
  firsts: number;
}

export interface State {
  hands: Card[][];
  /** Counted from 0. */
  kingdom: number;
  owner: number;
  /** Contracts the owner has not played yet, including those being played. */
  left: Contract[];
  /** Played in this deal: several negative ones, or a single one. Empty while the owner chooses. */
  contracts: Contract[];
  turn: number;
  /** Cards on the table, in the order they were played. */
  trick: Played[];
  lastTrick: { cards: Played[]; winner: number } | null;
  /** How many penalty points are still to be taken, which ends the deal at 0. */
  penaltyLeft: number;
  columns: Columns;
  /** Who got rid of all their cards, in order. */
  finished: number[];
  /** What this deal has brought everyone so far, by seat. */
  points: number[];
  /** Every finished deal, the first one first. */
  deals: Deal[];
  /** Between deals: who is ready for the next one. */
  dealOver: { ready: number[] } | null;
  isOver: boolean;
  tally: Tally[];
  turnsTaken: number;
  turnSeconds: number;
  /** The latest things that happened, the newest last. */
  news: News[];
}

export type Move =
  { type: 'announce'; contracts: Contract[] } | { type: 'play'; card: Card } | { type: 'ready' };

export interface View
  extends Omit<State, 'hands' | 'penaltyLeft' | 'tally' | 'turnsTaken' | 'turnSeconds'> {
  hand: Card[];
  /** How many cards everyone holds, by seat. */
  counts: number[];
  /** Cards this player may play now. */
  playable: Card[];
  /** Contracts this player may choose from now. */
  choices: Contract[];
  totals: number[];
}

const everyone = <T>(value: () => T): T[] => Array.from({ length: PLAYERS }, value);
/** Seats go counter-clockwise around the table. */
const after = (seat: number) => (seat + 1) % PLAYERS;
const noColumns = (): Columns => ({ spades: null, hearts: null, clubs: null, diamonds: null });

export const totalsOf = (deals: Deal[]) =>
  everyone(() => 0).map((_, seat) =>
    deals.reduce((sum, { points }) => sum + (points[seat] ?? 0), 0),
  );

function report(state: State, item: NewsItem) {
  const id = (state.news.at(-1)?.id ?? 0) + 1;
  state.news = [...state.news, { ...item, id }].slice(-NEWS_KEPT);
}

function dealCards(random: Random) {
  const cards = random.shuffle(DECK);
  return everyone(() => cards.splice(0, HAND_SIZE));
}

function canPlace(columns: Columns, card: Card) {
  const column = columns[suitOf(card)];
  const rank = rankOf(card);
  return column ? rank === column.low - 1 || rank === column.high + 1 : rank === JACK;
}

export function playableFor(state: State, seat: number): Card[] {
  const { contracts, trick, columns, turn, dealOver } = state;
  if (contracts.length === 0 || dealOver || turn !== seat) return [];
  const hand = state.hands[seat] ?? [];
  if (contracts.includes('trix')) return hand.filter((card) => canPlace(columns, card));
  const [led] = trick;
  if (!led) return hand;
  const following = hand.filter((card) => suitOf(card) === suitOf(led.card));
  return following.length > 0 ? following : hand;
}

function startDeal(state: State) {
  report(state, { type: 'deal', seat: state.owner, kingdom: state.kingdom });
  Object.assign(state, {
    contracts: [],
    turn: state.owner,
    trick: [],
    lastTrick: null,
    penaltyLeft: 0,
    columns: noColumns(),
    finished: [],
    points: everyone(() => 0),
    dealOver: null,
  } satisfies Partial<State>);
  const [only, ...others] = state.left;
  // There is nothing to choose for the last one.
  if (only && others.length === 0) announce(state, [only]);
}

function nextDeal(state: State, random: Random) {
  if (state.left.length === 0) {
    state.kingdom++;
    state.owner = after(state.owner);
    state.left = [...CONTRACTS];
  }
  state.hands = dealCards(random);
  startDeal(state);
}

function announce(state: State, contracts: Contract[]) {
  state.contracts = contracts;
  state.penaltyLeft = DECK.reduce((sum, card) => sum + penaltyOf(contracts, card), 0);
  report(state, { type: 'announce', seat: state.owner, contracts });
  if (contracts.includes('trix')) passUntilSomeoneCan(state);
}

/** Skips everyone who can't play. Someone always can, as all cards up to the next one are out. */
function passUntilSomeoneCan(state: State) {
  while (playableFor(state, state.turn).length === 0) {
    if (!state.finished.includes(state.turn)) report(state, { type: 'pass', seat: state.turn });
    state.turn = after(state.turn);
  }
}

function endDeal(state: State) {
  const { kingdom, owner, contracts, points } = state;
  state.deals.push({ kingdom, owner, contracts, points });
  state.left = state.left.filter((one) => !contracts.includes(one));
  state.dealOver = { ready: [] };
  state.isOver = kingdom === KINGDOMS - 1 && state.left.length === 0;
}

const addPoints = (state: State, seat: number, points: number) => {
  state.points[seat] = (state.points[seat] ?? 0) + points;
};

function finish(state: State, seat: number) {
  const points = TRIX_POINTS[state.finished.length] ?? 0;
  if (state.finished.length === 0) (state.tally[seat] as Tally).firsts++;
  state.finished.push(seat);
  addPoints(state, seat, points);
  report(state, { type: 'out', seat, points });
}

function placeCard(state: State, seat: number, card: Card) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  const column = state.columns[suit];
  state.columns[suit] = {
    low: Math.min(rank, column?.low ?? ACE),
    high: Math.max(rank, column?.high ?? LOWEST),
  };
  if (state.hands[seat]?.length === 0) finish(state, seat);
  if (state.finished.length === PLAYERS - 1) {
    finish(
      state,
      state.hands.findIndex((hand) => hand.length > 0),
    );
    endDeal(state);
    return;
  }
  state.turn = after(seat);
  passUntilSomeoneCan(state);
}

function takeTrick(state: State) {
  const { trick: cards, contracts } = state;
  const isCollections = contracts.includes('collections');
  const suit = suitOf((cards[0] as Played).card);
  const { seat: winner } = cards
    .filter(({ card }) => suitOf(card) === suit)
    .reduce((best, played) => (played.card > best.card ? played : best));
  const penalty = cards.reduce((sum, { card }) => sum + penaltyOf(contracts, card), 0);
  const points = isCollections ? TRICK_POINTS : penalty;
  addPoints(state, winner, points);
  const tally = state.tally[winner] as Tally;
  if (contracts.includes('king') && cards.some(({ card }) => card === KING_OF_HEARTS)) {
    tally.kings++;
  }
  if (contracts.includes('queens')) {
    tally.queens += cards.filter(({ card }) => rankOf(card) === QUEEN).length;
  }
  report(state, { type: 'trick', seat: winner, points });
  state.lastTrick = { cards, winner };
  state.trick = [];
  state.turn = winner;
  state.penaltyLeft -= penalty;
  const isDone = isCollections ? state.hands[winner]?.length === 0 : !state.penaltyLeft;
  if (isDone) endDeal(state);
}

function playCard(state: State, seat: number, card: Card) {
  const { contracts, trick } = state;
  const hand = state.hands[seat] as Card[];
  if (contracts.length === 0) throw new IllegalMove('Choose a contract first.');
  if (!hand.includes(card)) throw new IllegalMove("You don't have that card.");
  if (!playableFor(state, seat).includes(card)) {
    throw new IllegalMove(
      contracts.includes('trix')
        ? "That card doesn't fit on the table yet."
        : `You have to follow ${suitOf((trick[0] as Played).card)}.`,
    );
  }
  hand.splice(hand.indexOf(card), 1);
  state.turnsTaken++;
  report(state, { type: 'play', seat, card });
  if (contracts.includes('trix')) {
    placeCard(state, seat, card);
    return;
  }
  trick.push({ seat, card });
  if (trick.length === PLAYERS) takeTrick(state);
  else state.turn = after(seat);
}

function winners(state: State) {
  if (!state.isOver) return null;
  const totals = totalsOf(state.deals);
  const most = Math.max(...totals);
  return totals.flatMap((total, seat) => (total === most ? [seat] : []));
}

function active(state: State) {
  if (state.isOver) return [];
  const { dealOver } = state;
  if (!dealOver) return [state.turn];
  return state.hands.flatMap((_, seat) => (dealOver.ready.includes(seat) ? [] : [seat]));
}

export const trix: Game<State, Move, View> = {
  id: 'trix',
  name: 'Trix',
  description:
    'The trick-taking card game from Egypt and the Middle East. Four players, four kingdoms.',
  minPlayers: PLAYERS,
  maxPlayers: PLAYERS,
  spectators: true,
  options: OPTIONS,
  stats: [
    { id: 'firsts', name: 'First out in Trix', show: 'total' },
    { id: 'kings', name: 'Kings of hearts taken', show: 'total' },
    { id: 'queens', name: 'Queens taken', show: 'total' },
  ],
  version: 1,

  setup(_, random, options) {
    const hands = dealCards(random);
    const first = cardOf('hearts', 7);
    const state: State = {
      hands,
      kingdom: 0,
      owner: hands.findIndex((hand) => hand.includes(first)),
      left: [...CONTRACTS],
      contracts: [],
      turn: 0,
      trick: [],
      lastTrick: null,
      penaltyLeft: 0,
      columns: noColumns(),
      finished: [],
      points: [],
      deals: [],
      dealOver: null,
      isOver: false,
      tally: everyone(() => ({ kings: 0, queens: 0, firsts: 0 })),
      turnsTaken: 0,
      turnSeconds: Number(options.turnSeconds),
      news: [],
    };
    startDeal(state);
    return state;
  },

  active,

  parseMove(input) {
    if (typeof input !== 'object' || input === null) return;
    const { type, contracts, card } = input as Record<string, unknown>;
    if (type === 'ready') return { type };
    if (type === 'play')
      return DECK.includes(card as Card) ? { type, card: card as Card } : undefined;
    if (type !== 'announce') return;
    if (!Array.isArray(contracts)) return;
    const chosen = CONTRACTS.filter((contract) => contracts.includes(contract));
    // Anything left out here was unknown, or sent twice.
    if (chosen.length !== contracts.length || !canCombine(chosen)) return;
    return { type, contracts: chosen };
  },

  applyMove(old, seat, move, random) {
    const state = structuredClone(old);
    if (state.dealOver) {
      if (move.type !== 'ready') throw new IllegalMove('This deal is over.');
      state.dealOver.ready.push(seat);
      if (state.dealOver.ready.length === PLAYERS) nextDeal(state, random);
      return state;
    }
    if (move.type === 'ready') throw new IllegalMove('This deal is still going.');
    if (move.type === 'play') {
      playCard(state, seat, move.card);
      return state;
    }
    if (state.contracts.length > 0) throw new IllegalMove('The contract is already chosen.');
    if (!move.contracts.every((contract) => state.left.includes(contract))) {
      throw new IllegalMove("You can't choose that contract any more.");
    }
    state.turnsTaken++;
    announce(state, move.contracts);
    return state;
  },

  // Named one by one, so a secret added to the state is never sent by accident.
  viewFor: (state, seat) => ({
    kingdom: state.kingdom,
    owner: state.owner,
    left: state.left,
    contracts: state.contracts,
    turn: state.turn,
    trick: state.trick,
    lastTrick: state.lastTrick,
    columns: state.columns,
    finished: state.finished,
    points: state.points,
    deals: state.deals,
    dealOver: state.dealOver,
    isOver: state.isOver,
    news: state.news,
    hand: state.hands[seat] ?? [],
    counts: state.hands.map((hand) => hand.length),
    playable: playableFor(state, seat),
    choices: state.contracts.length === 0 && seat === state.owner ? state.left : [],
    totals: totalsOf(state.deals),
  }),

  winners,
  scores: ({ deals }) => totalsOf(deals),
  statsFor: ({ tally }) => tally.map((one) => ({ ...one })),

  countdowns(state) {
    if (state.isOver) return [];
    if (state.dealOver) return [{ id: `break-${state.deals.length}`, seconds: BREAK_SECONDS }];
    if (!state.turnSeconds) return [];
    const seconds = state.contracts.length
      ? state.turnSeconds
      : Math.max(LEAST_CHOOSING_SECONDS, state.turnSeconds);
    return [{ id: `turn-${state.turnsTaken}`, seconds }];
  },

  timeUp(old, random) {
    const state = structuredClone(old);
    if (state.dealOver) {
      nextDeal(state, random);
      return state;
    }
    const pick = <T>(items: T[]) => items[random.int(items.length)] as T;
    report(state, { type: 'timeout', seat: state.turn });
    if (state.contracts.length > 0) {
      playCard(state, state.turn, pick(playableFor(state, state.turn)));
    } else {
      state.turnsTaken++;
      announce(state, [pick(state.left)]);
    }
    return state;
  },
};

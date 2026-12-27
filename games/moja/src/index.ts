import { type Game, IllegalMove, type Random } from '@vibey/engine';
import {
  type ACTIONS,
  answers,
  COLORS,
  createCards,
  isNumber,
  isWild,
  matches,
  type NUMBERS,
  type WILDS,
} from './cards.ts';
import { type HouseRules, houseRulesFrom, OPTIONS } from './options.ts';

export type Color = (typeof COLORS)[number];
export type Face = (typeof NUMBERS)[number] | (typeof ACTIONS)[number] | (typeof WILDS)[number];

export interface Card {
  id: number;
  /** Null for wild cards. */
  color: Color | null;
  face: Face;
}

/** Something that happened, so that everyone can follow the game. */
export type News = { id: number; seat: number } & (
  | {
      type: 'play';
      card: Card;
      color: Color;
      jumpedIn: boolean;
      /** Who missed their turn because of it, and how many cards they took. */
      missed: { seat: number; took: number } | null;
      /** Whom they swapped hands with. */
      swapped: number | null;
      /** Whether every hand was passed along. */
      passed: boolean;
      /** How many cards are waiting for the next player. */
      stack: number;
    }
  | { type: 'draw'; count: number }
  /** Took a waiting stack. */
  | { type: 'take'; count: number }
  | { type: 'keep' }
  | { type: 'call' }
  | { type: 'catch'; victim: number; took: number }
);

export interface State {
  rules: HouseRules;
  hands: Card[][];
  /** The next card to draw is the last one. */
  drawPile: Card[];
  /** The top card is the last one. */
  discardPile: Card[];
  /** The colour to match. Differs from the top card's when that is wild. */
  color: Color;
  turn: number;
  /** 1 is clockwise. */
  direction: 1 | -1;
  /** The card this player just drew and may still play. Only its id. */
  drawn: number | null;
  /** How many cards the player whose turn it is has to take, unless they answer. */
  stack: number;
  /** Seats that called "Moja!" for the card they have left, or are about to have left. */
  called: number[];
  /** Who got down to one card without calling, until it is too late to catch them. */
  uncalled: number | null;
  /** The latest few things that happened, oldest first. */
  news: News[];
}

export type Move =
  | {
      type: 'play';
      card: number;
      /** For wild cards. */
      color: Color | null;
      /** For a 7: whose hand to take. */
      swap: number | null;
    }
  | { type: 'draw' | 'keep' | 'call' }
  | { type: 'catch'; seat: number };

export interface View {
  rules: HouseRules;
  hand: Card[];
  /** The ids of the cards this player can play now, including by jumping in. */
  playable: number[];
  /** Whether they just drew a card, and have to play or keep it. */
  hasDrawn: boolean;
  /** How many cards each seat holds. */
  counts: number[];
  top: Card;
  color: Color;
  turn: number;
  /** Who plays after this turn, unless a card changes that. */
  next: number;
  direction: 1 | -1;
  stack: number;
  called: number[];
  /** Who this player can catch. */
  canCatch: number | null;
  drawLeft: number;
  news: News[];
  /** Everyone's cards, once the game is over. */
  allHands: Card[][] | null;
}

const HAND_SIZE = 7;
const CATCH_PENALTY = 2;
const NEWS_KEPT = 3;
/** With this many players, one deck would run dry. */
const TWO_DECKS_FROM = 7;

const topOf = ({ discardPile }: State) => discardPile.at(-1) as Card;
const handOf = (state: State, seat: number) => state.hands[seat] as Card[];

function seatAfter({ hands, turn, direction }: State, steps = 1) {
  return (turn + direction * steps + hands.length * steps) % hands.length;
}

/** Takes cards from the draw pile, as far as there are any, and returns them. */
function draw(state: State, seat: number, count: number, random: Random): Card[] {
  const taken: Card[] = [];
  while (taken.length < count) {
    if (state.drawPile.length === 0) {
      state.drawPile = random.shuffle(state.discardPile.slice(0, -1));
      state.discardPile = [topOf(state)];
    }
    const card = state.drawPile.pop();
    if (!card) break;
    taken.push(card);
  }
  handOf(state, seat).push(...taken);
  return taken;
}

const isJumpIn = (card: Card, top: Card) =>
  !isWild(card) && card.color === top.color && card.face === top.face;

/** Whether the player whose turn it is could put this card down. */
const fits = (state: State, card: Card) =>
  state.stack > 0 ? answers(card, topOf(state)) : matches(card, topOf(state), state.color);

function playableIn(state: State, seat: number): number[] {
  if (winners(state)) return [];
  const { turn, drawn, rules } = state;
  const canPlay = (card: Card) =>
    seat === turn
      ? (drawn === null || card.id === drawn) && fits(state, card)
      : rules.jumpIn && isJumpIn(card, topOf(state));
  return handOf(state, seat)
    .filter(canPlay)
    .map((card) => card.id);
}

function winners({ hands }: State) {
  const winner = hands.findIndex((hand) => hand.length === 0);
  return winner < 0 ? null : [winner];
}

type NewsItem = News extends infer Item ? (Item extends News ? Omit<Item, 'id'> : never) : never;

function report(state: State, item: NewsItem) {
  const id = (state.news.at(-1)?.id ?? 0) + 1;
  state.news = [...state.news, { ...item, id } as News].slice(-NEWS_KEPT);
}

/** Whether playing this card means choosing whose hand to take. */
export const needsSwap = (rules: HouseRules, card: Card, handSize: number) =>
  rules.sevensAndZeros && card.face === '7' && handSize > 1;

function play(state: State, seat: number, move: Move & { type: 'play' }, random: Random) {
  const { rules, hands } = state;
  const hand = handOf(state, seat);
  const jumpedIn = state.turn !== seat;
  if (jumpedIn && !rules.jumpIn) throw new IllegalMove("It isn't your turn.");
  const card = hand.find((held) => held.id === move.card);
  if (!card) throw new IllegalMove("You don't have that card.");
  if (jumpedIn) {
    if (!isJumpIn(card, topOf(state))) {
      throw new IllegalMove('You can only jump in with exactly the same card.');
    }
  } else if (state.drawn !== null && card.id !== state.drawn) {
    throw new IllegalMove('You can only play the card you just drew.');
  } else if (!fits(state, card)) {
    throw new IllegalMove(
      state.stack > 0 ? 'Answer with an equal or higher draw card.' : "That card doesn't match.",
    );
  }
  const color = card.color ?? move.color;
  if (!color) throw new IllegalMove('Choose a colour for your wild card.');
  const swapped = needsSwap(rules, card, hand.length) ? move.swap : null;
  if (needsSwap(rules, card, hand.length)) {
    if (swapped === null || swapped === seat || !hands[swapped]) {
      throw new IllegalMove('Choose someone to swap hands with.');
    }
  }

  const left = hand.filter((held) => held !== card);
  hands[seat] = left;
  state.discardPile.push(card);
  state.color = color;
  // Someone who jumps in takes over the turn.
  state.turn = seat;
  if (card.face === 'reverse') state.direction = state.direction === 1 ? -1 : 1;

  const isLast = left.length === 0;
  const passed = rules.sevensAndZeros && card.face === '0' && !isLast;
  if (swapped !== null) {
    hands[seat] = handOf(state, swapped);
    hands[swapped] = left;
  } else if (passed) {
    const { direction } = state;
    state.hands = hands.map((_, i) => handOf(state, (i - direction + hands.length) % hands.length));
  }
  const handsMoved = swapped !== null || passed;
  if (handsMoved) state.called = [];

  const takes = card.face === 'draw two' ? 2 : card.face === 'wild draw four' ? 4 : 0;
  state.stack += takes;
  // With 2 players, a reverse works like a skip.
  const isSkip = card.face === 'skip' || (card.face === 'reverse' && hands.length === 2);
  let missed: (News & { type: 'play' })['missed'] = null;
  // Nobody can answer the last card of the game.
  if ((takes > 0 && (!rules.stacking || isLast)) || isSkip) {
    const victim = seatAfter(state);
    missed = { seat: victim, took: draw(state, victim, state.stack, random).length };
    state.stack = 0;
  }
  const { stack } = state;
  report(state, { type: 'play', seat, card, color, jumpedIn, missed, swapped, passed, stack });
  endTurn(state, missed ? 2 : 1);
  if (left.length === 1 && !handsMoved && !state.called.includes(seat)) state.uncalled = seat;
}

function drawCards(state: State, seat: number, random: Random) {
  if (state.stack > 0) {
    report(state, { type: 'take', seat, count: draw(state, seat, state.stack, random).length });
    state.stack = 0;
    return endTurn(state);
  }
  if (state.drawn !== null) throw new IllegalMove('You have already drawn a card.');
  let count = 0;
  let card: Card | undefined;
  do {
    [card] = draw(state, seat, 1, random);
    if (card) count++;
  } while (state.rules.drawUntil && card && !fits(state, card));
  report(state, { type: 'draw', seat, count });
  if (!card || !fits(state, card)) return endTurn(state);
  state.drawn = card.id;
  forgetCalls(state);
}

function endTurn(state: State, steps = 1) {
  state.turn = seatAfter(state, steps);
  state.drawn = null;
  forgetCalls(state);
}

/** Once someone plays or draws, it is too late to catch anyone, and calls count only for one card. */
function forgetCalls(state: State) {
  state.uncalled = null;
  state.called = state.called.filter((seat) => handOf(state, seat).length === 1);
}

function call(state: State, seat: number) {
  if (state.called.includes(seat)) throw new IllegalMove('You have already called.');
  const isAboutTo = state.turn === seat && handOf(state, seat).length === 2;
  if (!isAboutTo && state.uncalled !== seat) {
    throw new IllegalMove('Only call "Moja!" when you play your second-to-last card.');
  }
  state.called.push(seat);
  if (state.uncalled === seat) state.uncalled = null;
  report(state, { type: 'call', seat });
}

function catchPlayer(state: State, seat: number, victim: number, random: Random) {
  if (victim === seat || state.uncalled !== victim) {
    throw new IllegalMove('Too late to catch them.');
  }
  state.uncalled = null;
  const took = draw(state, victim, CATCH_PENALTY, random).length;
  report(state, { type: 'catch', seat, victim, took });
}

export const moja: Game<State, Move, View> = {
  id: 'moja',
  name: 'Moja',
  description: 'Match the colour or the number, and be the first to get rid of your cards.',
  minPlayers: 2,
  maxPlayers: 10,
  options: OPTIONS,
  version: 1,
  setup(playerCount, random, options) {
    const pile = random.shuffle(createCards(playerCount >= TWO_DECKS_FROM ? 2 : 1));
    const hands = Array.from({ length: playerCount }, () => pile.splice(0, HAND_SIZE));
    // Nobody has seen the pile, so leaving the cards passed over where they are gives nothing away.
    const [first] = pile.splice(pile.findIndex(isNumber), 1) as [Card];
    return {
      rules: houseRulesFrom(options),
      hands,
      drawPile: pile,
      discardPile: [first],
      color: first.color as Color,
      turn: 0,
      direction: 1,
      drawn: null,
      stack: 0,
      called: [],
      uncalled: null,
      news: [],
    };
  },
  // Anyone may call, catch or try to jump in, so this gives nothing away.
  active: (state) => (winners(state) ? [] : state.hands.map((_, seat) => seat)),
  turn: (state) => [state.turn],
  parseMove(input) {
    const {
      type,
      card,
      color = null,
      swap = null,
      seat,
    } = (input ?? {}) as Record<string, unknown>;
    if (type === 'draw' || type === 'keep' || type === 'call') return { type };
    if (type === 'catch') return typeof seat === 'number' ? { type, seat } : undefined;
    if (type !== 'play' || typeof card !== 'number') return;
    if (color !== null && !COLORS.includes(color as Color)) return;
    if (swap !== null && typeof swap !== 'number') return;
    return { type, card, color: color as Color | null, swap };
  },
  applyMove(old, seat, move, random) {
    const state = structuredClone(old);
    if (move.type === 'play') play(state, seat, move, random);
    else if (move.type === 'call') call(state, seat);
    else if (move.type === 'catch') catchPlayer(state, seat, move.seat, random);
    else if (state.turn !== seat) throw new IllegalMove("It isn't your turn.");
    else if (move.type === 'draw') drawCards(state, seat, random);
    else {
      if (state.drawn === null) throw new IllegalMove('Play a card or draw one.');
      report(state, { type: 'keep', seat });
      endTurn(state);
    }
    return state;
  },
  viewFor: (state, seat) => ({
    rules: state.rules,
    hand: handOf(state, seat),
    playable: playableIn(state, seat),
    // Others must not learn that the card can be played, beyond seeing that the turn goes on.
    hasDrawn: state.turn === seat && state.drawn !== null,
    counts: state.hands.map((hand) => hand.length),
    top: topOf(state),
    color: state.color,
    turn: state.turn,
    next: seatAfter(state),
    direction: state.direction,
    drawLeft: state.drawPile.length,
    stack: state.stack,
    called: state.called,
    // Someone who forgot to call isn't told, so nobody is reminded.
    canCatch: winners(state) || state.uncalled === seat ? null : state.uncalled,
    news: state.news,
    allHands: winners(state) ? state.hands : null,
  }),
  winners,
};

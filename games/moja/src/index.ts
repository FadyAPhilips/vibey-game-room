import { type Game, IllegalMove, type Random } from '@vibey/engine';
import {
  type ACTIONS,
  actsAs,
  COLORS,
  createCards,
  DRAWS,
  isNumber,
  isWild,
  matches,
  type NUMBERS,
  pointsFor,
  type WILDS,
} from './cards.ts';
import { type HouseRules, houseRulesFrom, OPTIONS } from './options.ts';
import { aboutSpecial, type Special, specialsFrom } from './specials.ts';

export type Color = (typeof COLORS)[number];
export type Face =
  (typeof NUMBERS)[number] | (typeof ACTIONS)[number] | (typeof WILDS)[number] | Special;

export interface Card {
  id: number;
  /** Null for wild and special cards. */
  color: Color | null;
  face: Face;
}

/** What the player whose turn it is has to do, unless they can answer. */
export type Waiting =
  /** Draw this many cards. `level` is the highest draw card, which an answer has to match. */
  | { type: 'stack'; count: number; level: number }
  /** Draw until they get this colour. */
  | { type: 'roulette'; color: Color };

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
      /** What a mirror became. */
      copied: Card | null;
      /** Whom they chose to go next. */
      sentTo: number | null;
      /** How many of their own cards they got rid of. */
      dropped: number;
      /** Whether all the cards were collected and dealt again. */
      dealt: boolean;
      /** Who else had to draw, without missing a turn. */
      drew: { seat: number; count: number }[];
      /** What the next player faces. */
      waiting: Waiting | null;
    }
  | { type: 'draw'; count: number }
  /** Took what was waiting for them. */
  | { type: 'take'; count: number }
  | { type: 'keep' }
  | { type: 'call' }
  | { type: 'catch'; victim: number; took: number }
  /** Left the match. */
  | { type: 'leave' }
  /** Ran out of time. */
  | { type: 'timeout' }
  /** Won a round, but the match goes on. */
  | { type: 'round'; round: number }
  /** Starts a new round. */
  | { type: 'deal'; round: number }
);

export interface RoundOver {
  winner: number;
  /** What everyone got for the cards they had left, by seat. */
  points: number[];
  /** Seats that are ready for the next round. */
  ready: number[];
}

export interface State {
  rules: HouseRules;
  /** The special cards in this game. */
  specials: Special[];
  /** By seat. Empty for someone who left. */
  hands: Card[][];
  /** Seats that left the match. */
  left: number[];
  /** The next card to draw is the last one. */
  drawPile: Card[];
  /** The top card is the last one. */
  discardPile: Card[];
  /** What the top card counts as. Only differs for a mirror. */
  acting: Card;
  /** The colour to match. Differs from the top card's when that is wild. */
  color: Color;
  turn: number;
  /** How many turns have ended, so that each has a countdown of its own. */
  turnsTaken: number;
  /** How long a turn may last. Zero without a turn timer. */
  turnSeconds: number;
  /** 1 is clockwise. */
  direction: 1 | -1;
  /** The card this player just drew and may still play. Only its id. */
  drawn: number | null;
  waiting: Waiting | null;
  /** Seats that called "Moja!" for the card they have left, or are about to have left. */
  called: number[];
  /** Who got down to one card without calling, until it is too late to catch them. */
  uncalled: number | null;
  /** Whoever gets this many points loses the match. Zero for a match of one round. */
  pointLimit: number;
  /** Counts from 1. */
  round: number;
  /** Everyone's points so far, by seat. */
  totals: number[];
  /** Between two rounds, and after the last one. Only in a match to points. */
  roundOver: RoundOver | null;
  /** The latest few things that happened, oldest first. */
  news: News[];
}

export type Move =
  | {
      type: 'play';
      card: number;
      /** For wild cards. */
      color: Color | null;
      /** For a 7, whose hand to take. For a super skip, who goes next. */
      target: number | null;
    }
  /** The last one is for being ready for the next round. */
  | { type: 'draw' | 'keep' | 'call' | 'ready' }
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
  /** Seats that left the match. */
  left: number[];
  top: Card;
  /** What the top card counts as. Only differs for a mirror. */
  acting: Card;
  color: Color;
  turn: number;
  /** Who plays after this turn, unless a card changes that. */
  next: number;
  direction: 1 | -1;
  waiting: Waiting | null;
  called: number[];
  /** Who this player can catch. */
  canCatch: number | null;
  drawLeft: number;
  news: News[];
  pointLimit: number;
  round: number;
  totals: number[];
  roundOver: RoundOver | null;
  isMatchOver: boolean;
  /** Everyone's cards, once the round is over. */
  allHands: Card[][] | null;
}

const NEW_COLORS: Record<string, Color> = {
  orange: 'yellow',
  pink: 'red',
  teal: 'green',
  purple: 'blue',
};
const oneRound = (playerCount: number) => ({
  pointLimit: 0,
  round: 1,
  totals: Array<number>(playerCount).fill(0),
  roundOver: null,
});
const HAND_SIZE = 7;
const CATCH_PENALTY = 2;
const NEWS_KEPT = 3;
/** How long everyone may look at the result of a round. */
const BREAK_SECONDS = 30;
/** With this many players, one deck would run dry. */
const TWO_DECKS_FROM = 7;

const topOf = ({ discardPile }: State) => discardPile.at(-1) as Card;
const handOf = (state: State, seat: number) => state.hands[seat] as Card[];

/** Everyone still in the match, by seat. */
const seatsIn = ({ hands, left }: State) =>
  hands.map((_, seat) => seat).filter((seat) => !left.includes(seat));

/** Everyone else still in the match, in the order they play after this turn. */
function othersAfter({ hands, left, turn, direction }: State) {
  return hands
    .slice(1)
    .map((_, i) => (turn + direction * (i + 1) + hands.length) % hands.length)
    .filter((seat) => !left.includes(seat));
}

/** Who plays this many turns later. With 2 players, that can be the same player again. */
function seatAfter(state: State, steps = 1) {
  const order = [state.turn, ...othersAfter(state)];
  return order[steps % order.length] as number;
}

/** Takes cards from the draw pile, as far as there are any, and returns them. */
function draw(state: State, seat: number, count: number, random: Random): Card[] {
  const taken: Card[] = [];
  while (taken.length < count) {
    if (state.drawPile.length === 0) {
      // Special cards leave the game once used. If they came back, large hands would never shrink.
      const reused = state.discardPile.slice(0, -1).filter((card) => !aboutSpecial(card.face));
      state.drawPile = random.shuffle(reused);
      state.discardPile = [topOf(state)];
    }
    const card = state.drawPile.pop();
    if (!card) break;
    taken.push(card);
  }
  handOf(state, seat).push(...taken);
  return taken;
}

/** Draws until a card of this colour, and returns how many it took. */
function drawColor(state: State, seat: number, color: Color, random: Random): number {
  let count = 0;
  while (true) {
    const [card] = draw(state, seat, 1, random);
    if (!card) return count;
    count++;
    if (card.color === color) return count;
  }
}

/** Whether a card can be played out of turn now. */
function canJumpIn({ rules, waiting, acting }: State, card: Card) {
  // Without stacking, what is waiting is meant for one player only.
  if (!rules.jumpIn || (waiting && !rules.stacking)) return false;
  return !isWild(card) && card.color === acting.color && card.face === acting.face;
}

/** Whether the player whose turn it is could put this card down. */
function fits({ rules, waiting, acting, color }: State, card: Card) {
  if (!waiting) return matches(card, acting, color);
  const { face } = actsAs(card, acting);
  if (face === 'super reverse') return true;
  return waiting.type === 'stack' && rules.stacking && (DRAWS[face] ?? 0) >= waiting.level;
}

function playableIn(state: State, seat: number): number[] {
  if (isPlayOver(state)) return [];
  const { turn, drawn } = state;
  const canPlay = (card: Card) =>
    seat === turn
      ? (drawn === null || card.id === drawn) && fits(state, card)
      : canJumpIn(state, card);
  return handOf(state, seat)
    .filter(canPlay)
    .map((card) => card.id);
}

function winners(state: State) {
  const seats = seatsIn(state);
  if (seats.length === 1) return seats;
  const { pointLimit, roundOver, totals } = state;
  if (pointLimit === 0) {
    const winner = seats.find((seat) => handOf(state, seat).length === 0);
    return winner === undefined ? null : [winner];
  }
  if (!roundOver || !isLimitReached(state)) return null;
  const pointsOf = (seat: number) => totals[seat] as number;
  const fewest = Math.min(...seats.map(pointsOf));
  return seats.filter((seat) => pointsOf(seat) === fewest);
}

const isLimitReached = ({ pointLimit, totals }: State) =>
  pointLimit > 0 && totals.some((total) => total >= pointLimit);

/** Whether nobody can play now, because the round or the match is over. */
const isPlayOver = (state: State) => state.roundOver !== null || winners(state) !== null;

/** In a match to points, adds up what everyone has left once someone goes out. */
function endRound(state: State) {
  const winner = seatsIn(state).find((seat) => handOf(state, seat).length === 0);
  if (state.pointLimit === 0 || winner === undefined) return;
  const points = state.hands.map((hand) => hand.reduce((sum, card) => sum + pointsFor(card), 0));
  state.totals = state.totals.map((total, seat) => total + (points[seat] as number));
  state.roundOver = { winner, points, ready: [] };
  state.uncalled = null;
  if (!winners(state)) report(state, { type: 'round', seat: winner, round: state.round });
}

/** Shuffles all the cards and gives everyone in the match a new hand. */
function deal(playerCount: number, left: number[], specials: Special[], random: Random) {
  const decks = playerCount - left.length >= TWO_DECKS_FROM ? 2 : 1;
  const pile = random.shuffle(createCards(decks, specials));
  const hands = Array.from({ length: playerCount }, (_, seat) =>
    left.includes(seat) ? [] : pile.splice(0, HAND_SIZE),
  );
  // Nobody has seen the pile, so leaving the cards passed over where they are gives nothing away.
  const [first] = pile.splice(pile.findIndex(isNumber), 1) as [Card];
  return {
    hands,
    drawPile: pile,
    discardPile: [first],
    acting: first,
    color: first.color as Color,
    direction: 1 as const,
    drawn: null,
    waiting: null,
    called: [],
    uncalled: null,
    roundOver: null,
  };
}

/** Whoever won the last round starts, or the next player if they left since. */
function nextRound(state: State, { winner }: RoundOver, random: Random) {
  Object.assign(state, deal(state.hands.length, state.left, state.specials, random));
  state.turn = winner;
  passTurn(state, state.left.includes(winner) ? seatAfter(state) : winner);
  state.round++;
  report(state, { type: 'deal', seat: state.turn, round: state.round });
  // The last round is no longer news.
  state.news = state.news.slice(-1);
}

function beReady(state: State, seat: number, random: Random) {
  const { roundOver } = state;
  if (!roundOver) throw new IllegalMove('The next round has already started.');
  if (!roundOver.ready.includes(seat)) roundOver.ready.push(seat);
  if (notReady(state).length === 0) nextRound(state, roundOver, random);
}

const notReady = (state: State) =>
  seatsIn(state).filter((seat) => !state.roundOver?.ready.includes(seat));

type NewsItem = News extends infer Item ? (Item extends News ? Omit<Item, 'id'> : never) : never;

function report(state: State, item: NewsItem) {
  const id = (state.news.at(-1)?.id ?? 0) + 1;
  state.news = [...state.news, { ...item, id } as News].slice(-NEWS_KEPT);
}

/** What someone has to choose when they play this card. */
export function choicesFor(rules: HouseRules, card: Card, last: Card, handSize: number) {
  const { face, color } = actsAs(card, last);
  const swaps = rules.sevensAndZeros && face === '7';
  // Someone's last card wins at once, so it doesn't matter whom they would have chosen.
  return { color: color === null, target: handSize > 1 && (swaps || face === 'super skip') };
}

type Played = NewsItem & { type: 'play' };

function play(state: State, seat: number, move: Move & { type: 'play' }, random: Random) {
  const { rules, hands } = state;
  const hand = handOf(state, seat);
  const jumpedIn = state.turn !== seat;
  if (jumpedIn && !rules.jumpIn) throw new IllegalMove("It isn't your turn.");
  const card = hand.find((held) => held.id === move.card);
  if (!card) throw new IllegalMove("You don't have that card.");
  if (jumpedIn) {
    if (!canJumpIn(state, card)) {
      throw new IllegalMove('You can only jump in with exactly the same card.');
    }
  } else if (state.drawn !== null && card.id !== state.drawn) {
    throw new IllegalMove('You can only play the card you just drew.');
  } else if (!fits(state, card)) {
    throw new IllegalMove(
      state.waiting ? "That card can't answer this." : "That card doesn't match.",
    );
  }
  const choices = choicesFor(rules, card, state.acting, hand.length);
  const acting = actsAs(card, state.acting);
  const color = acting.color ?? move.color;
  if (!color) throw new IllegalMove('Choose a colour.');
  const target = choices.target ? move.target : null;
  if (choices.target && (target === null || target === seat || !seatsIn(state).includes(target))) {
    throw new IllegalMove('Choose another player.');
  }

  const left = hand.filter((held) => held !== card);
  hands[seat] = left;
  state.discardPile.push(card);
  state.acting = acting;
  state.color = color;
  // Someone who jumps in takes over the turn.
  state.turn = seat;
  const played: Played = {
    type: 'play',
    seat,
    card,
    color,
    jumpedIn,
    copied: acting.face === card.face ? null : acting,
    missed: null,
    swapped: null,
    passed: false,
    sentTo: null,
    dropped: 0,
    dealt: false,
    drew: [],
    waiting: null,
  };

  passTrouble(state, acting.face, left.length === 0, played, random);
  if (left.length > 0) applyEffect(state, acting.face, target, played, random);
  played.waiting = state.waiting;
  report(state, played);

  endTurn(state, played.sentTo ?? seatAfter(state, played.missed ? 2 : 1));
  const isDown = left.length === 1 && handOf(state, seat).length === 1;
  const handsMoved = played.swapped !== null || played.passed || played.dealt;
  if (isDown && !handsMoved && !state.called.includes(seat)) state.uncalled = seat;
  endRound(state);
}

/** Turning around, skipping, and what the next player has to draw. */
function passTrouble(state: State, face: Face, isLast: boolean, played: Played, random: Random) {
  const isReflected = face === 'super reverse' && state.waiting !== null;
  const turnsAround = face === 'reverse' || face === 'super reverse';
  if (turnsAround || face === 'reverse +4') state.direction = state.direction === 1 ? -1 : 1;

  const takes = DRAWS[face];
  if (takes) {
    const before = state.waiting?.type === 'stack' ? state.waiting.count : 0;
    state.waiting = { type: 'stack', count: before + takes, level: takes };
  }
  if (face === 'colour roulette' && !isLast)
    state.waiting = { type: 'roulette', color: state.color };

  // Waits even if this player can't answer, as skipping the wait would show what they hold.
  const canBeAnswered = state.rules.stacking || state.specials.includes('super reverse');
  const { waiting } = state;
  const isSkip =
    // With 2 players, a reverse works like a skip.
    face === 'skip' || (turnsAround && !isReflected && seatsIn(state).length === 2);
  if (waiting?.type === 'stack' && (isLast || !canBeAnswered)) {
    const victim = seatAfter(state);
    const took = draw(state, victim, waiting.count, random).length;
    played.missed = { seat: victim, took };
    state.waiting = null;
  } else if (isSkip) played.missed = { seat: seatAfter(state), took: 0 };
}

/** What a card does to anyone's hand, and who it sends the turn to. */
function applyEffect(
  state: State,
  face: Face,
  target: number | null,
  played: Played,
  random: Random,
) {
  const { hands, rules, color } = state;
  const { seat } = played;
  const others = othersAfter(state);
  const hand = handOf(state, seat);
  /** Under the top card, as if they had been played before it. */
  const drop = (cards: Card[]) => {
    hands[seat] = hand.filter((card) => !cards.includes(card));
    state.discardPile.splice(-1, 0, ...cards);
    played.dropped = cards.length;
  };

  switch (face) {
    case '7':
      if (!rules.sevensAndZeros || target === null) return;
      hands[seat] = handOf(state, target);
      hands[target] = hand;
      played.swapped = target;
      break;
    case '0': {
      if (!rules.sevensAndZeros) return;
      const order = [seat, ...others];
      state.hands = hands.with(seat, handOf(state, order.at(-1) as number));
      others.forEach((to, i) => {
        state.hands[to] = hands[order[i] as number] as Card[];
      });
      played.passed = true;
      break;
    }
    case 'communism': {
      const all = random.shuffle(hands.flat());
      // Starts with the next player, so that whoever played it never gets more than the others.
      const order = [...others, seat];
      state.hands = hands.map((_, i) => all.filter((_, card) => order[card % order.length] === i));
      played.dealt = true;
      break;
    }
    case 'half hand':
      return drop(random.shuffle(hand).slice(0, Math.floor(hand.length / 2)));
    case 'bleach':
      return drop(hand.filter((card) => card.color === color));
    case 'super skip':
      played.sentTo = target;
      return;
    case 'super +4':
      played.drew = others.map((i) => ({ seat: i, count: draw(state, i, 4, random).length }));
      return;
    case 'deny moja':
      played.drew = others
        .filter((i) => handOf(state, i).length === 1)
        .map((i) => ({ seat: i, count: draw(state, i, 6, random).length }));
      return;
    case 'super colour roulette':
      played.drew = others.map((i) => ({ seat: i, count: drawColor(state, i, color, random) }));
      return;
    default:
      return;
  }
  // The hands have moved, so calls for them no longer count.
  state.called = [];
}

function drawCards(state: State, seat: number, random: Random) {
  const { waiting } = state;
  if (waiting) {
    const count =
      waiting.type === 'stack'
        ? draw(state, seat, waiting.count, random).length
        : drawColor(state, seat, waiting.color, random);
    report(state, { type: 'take', seat, count });
    state.waiting = null;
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

function endTurn(state: State, next = seatAfter(state)) {
  passTurn(state, next);
  forgetCalls(state);
}

function passTurn(state: State, next: number) {
  state.turn = next;
  state.turnsTaken++;
  state.drawn = null;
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

function leave(state: State, seat: number, random: Random) {
  // Whatever was waiting for them now waits for the next player.
  if (state.turn === seat) passTurn(state, seatAfter(state));
  state.left.push(seat);
  state.drawPile = random.shuffle([...state.drawPile, ...handOf(state, seat)]);
  state.hands[seat] = [];
  state.called = state.called.filter((other) => other !== seat);
  if (state.uncalled === seat) state.uncalled = null;
  report(state, { type: 'leave', seat });
  // Everyone else may have been waiting for them.
  const { roundOver } = state;
  if (roundOver && !winners(state) && notReady(state).length === 0) {
    nextRound(state, roundOver, random);
  }
}

export const moja: Game<State, Move, View> = {
  id: 'moja',
  name: 'Moja',
  description: 'Match the colour or the number, and be the first to get rid of your cards.',
  minPlayers: 2,
  maxPlayers: 10,
  options: OPTIONS,
  version: 2,
  lowestScoreWins: true,
  // Version 1 had other colours, and every match was one round.
  upgrade(old) {
    const state = JSON.parse(JSON.stringify(old), (key, value) =>
      key === 'color' ? (NEW_COLORS[value] ?? value) : value,
    ) as State;
    return { ...state, ...oneRound(state.hands.length) };
  },
  setup(playerCount, random, options) {
    const specials = specialsFrom(options);
    return {
      ...oneRound(playerCount),
      ...deal(playerCount, [], specials, random),
      pointLimit: Number(options.pointLimit ?? 0),
      rules: houseRulesFrom(options),
      specials,
      left: [],
      turn: 0,
      turnsTaken: 0,
      turnSeconds: Number(options.turnSeconds ?? 0),
      news: [],
    };
  },
  // Anyone may call, catch or try to jump in, so this gives nothing away.
  active(state) {
    if (winners(state)) return [];
    return state.roundOver ? notReady(state) : seatsIn(state);
  },
  turn: (state) => (state.roundOver ? notReady(state) : [state.turn]),
  parseMove(input) {
    const {
      type,
      card,
      color = null,
      target = null,
      seat,
    } = (input ?? {}) as Record<string, unknown>;
    if (type === 'draw' || type === 'keep' || type === 'call' || type === 'ready') return { type };
    if (type === 'catch') return typeof seat === 'number' ? { type, seat } : undefined;
    if (type !== 'play' || typeof card !== 'number') return;
    if (color !== null && !COLORS.includes(color as Color)) return;
    if (target !== null && typeof target !== 'number') return;
    return { type, card, color: color as Color | null, target };
  },
  applyMove(old, seat, move, random) {
    const state = structuredClone(old);
    if (move.type === 'ready') beReady(state, seat, random);
    else if (state.roundOver) throw new IllegalMove('This round is over.');
    else if (move.type === 'play') play(state, seat, move, random);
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
  leave(old, seat, random) {
    const state = structuredClone(old);
    leave(state, seat, random);
    return state;
  },
  viewFor: (state, seat) => ({
    rules: state.rules,
    hand: handOf(state, seat),
    playable: playableIn(state, seat),
    // Others must not learn that the card can be played, beyond seeing that the turn goes on.
    hasDrawn: state.turn === seat && state.drawn !== null,
    counts: state.hands.map((hand) => hand.length),
    left: state.left,
    top: topOf(state),
    acting: state.acting,
    color: state.color,
    turn: state.turn,
    next: seatAfter(state),
    direction: state.direction,
    drawLeft: state.drawPile.length,
    waiting: state.waiting,
    called: state.called,
    // Someone who forgot to call isn't told, so nobody is reminded.
    canCatch: isPlayOver(state) || state.uncalled === seat ? null : state.uncalled,
    news: state.news,
    pointLimit: state.pointLimit,
    round: state.round,
    totals: state.totals,
    roundOver: state.roundOver,
    isMatchOver: winners(state) !== null,
    allHands: isPlayOver(state) ? state.hands : null,
  }),
  winners,
  // Nobody is given points for a match that ended because the others left.
  scores: (state) => (isLimitReached(state) ? state.totals : null),
  countdowns(state) {
    if (winners(state)) return [];
    if (state.roundOver) return [{ id: `break-${state.round}`, seconds: BREAK_SECONDS }];
    if (!state.turnSeconds) return [];
    return [{ id: `turn-${state.turnsTaken}`, seconds: state.turnSeconds }];
  },
  timeUp(old, random) {
    const state = structuredClone(old);
    const { turn, turnsTaken, roundOver } = state;
    if (roundOver) {
      nextRound(state, roundOver, random);
      return state;
    }
    report(state, { type: 'timeout', seat: turn });
    if (state.drawn === null) drawCards(state, turn, random);
    // They keep a card they could have played.
    if (state.turnsTaken === turnsTaken) endTurn(state);
    return state;
  },
};

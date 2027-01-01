import { type Game, IllegalMove, type Random } from '@vibey/engine';
import {
  ACTIONS,
  type Action,
  cardOf,
  DECK,
  DISTRICTS,
  type District,
  districtsOf,
  isAction,
  isJoker,
  isPlace,
  nameOf,
  totalOf,
  worthOf,
} from './cards.ts';
import { OPTIONS } from './options.ts';
import { payableFrom, suggestPayment } from './payment.ts';
import {
  bestDistrict,
  buildingsOn,
  canBuild,
  completeIn,
  isComplete,
  type Pile,
  rentOf,
  tidy,
} from './piles.ts';

export type { Pile } from './piles.ts';

/** With more players, there are two decks. */
const MOST_WITH_ONE_DECK = 5;
const HAND_SIZE = 5;
export const HAND_LIMIT = 7;
export const PLAYS = 3;
const DRAW = 2;
const DRAW_WHEN_EMPTY = 5;
const PAY_UP = 5;
const PARTY = 2;
const ANSWER_SECONDS = 20;
/** Enough for the game log. All of it is saved and sent after every move. */
const NEWS_KEPT = 60;

export type Reason = 'rent' | 'payUp' | 'party';
type Taking = 'swipe' | 'swap' | 'takeover';

/** What happens to whoever accepts it. */
export type Effect =
  | { type: 'charge'; why: Reason; amount: number; district: District | null }
  | { type: 'swipe'; take: number }
  | { type: 'swap'; take: number; give: number }
  | { type: 'takeover'; pile: number };

/** A card that was used on other players, who have to answer it. */
export interface Pending {
  id: number;
  by: number;
  effect: Effect;
  /** Who it still has to be settled with, and how many times No way was played about it. */
  open: { seat: number; noWays: number }[];
}

export type News = { id: number } & NewsItem;
type NewsItem =
  | { type: 'start'; seat: number }
  | { type: 'draw'; seat: number; count: number }
  | { type: 'reshuffle' }
  | { type: 'bank'; seat: number; card: number }
  | { type: 'place'; seat: number; card: number; district: District }
  | { type: 'move'; seat: number; card: number; district: District }
  | { type: 'build'; seat: number; card: number; district: District }
  | { type: 'complete'; seat: number; district: District }
  | { type: 'fresh'; seat: number; card: number }
  | {
      type: 'charge';
      seat: number;
      cards: number[];
      why: Reason;
      amount: number;
      district: District | null;
      /** Null for everyone. */
      victim: number | null;
    }
  | { type: 'paid'; seat: number; to: number; cards: number[] }
  | { type: 'broke'; seat: number }
  /** Someone wants these cards, and the other player has to answer. */
  | {
      type: 'want';
      seat: number;
      victim: number;
      card: number;
      how: Taking;
      district: District;
      take: number[];
      give: number | null;
    }
  | {
      type: 'took';
      seat: number;
      victim: number;
      how: Taking;
      district: District;
      take: number[];
      give: number | null;
    }
  | { type: 'noWay'; seat: number; other: number; card: number }
  | { type: 'discard'; seat: number; count: number }
  | { type: 'timeout'; seat: number }
  | { type: 'leave'; seat: number }
  | { type: 'win'; seat: number }
  /** No card is left to draw or play, so the most complete sets win. */
  | { type: 'stuck'; winners: number[] };

/** What the end of the match and profiles show. */
export interface Tally {
  collected: number;
  paid: number;
  taken: number;
  noWays: number;
}

export interface State {
  hands: number[][];
  banks: number[][];
  /** What everyone has on the table, by seat. */
  piles: Pile[][];
  /** The last one is drawn first. */
  drawPile: number[];
  playPile: number[];
  turn: number;
  playsLeft: number;
  pending: Pending | null;
  /** How many complete sets of different colours it takes. */
  goal: number;
  /** Who won, or null while it is still going. */
  won: number[] | null;
  /** How many turns in a row ended with no card left to draw or play. */
  idleTurns: number;
  /** Who left the match. */
  left: number[];
  /** For numbering piles and pending cards. */
  nextId: number;
  turnsTaken: number;
  turnSeconds: number;
  tally: Tally[];
  /** The latest things that happened, the newest last. */
  news: News[];
}

export type Move =
  | { type: 'bank'; card: number }
  | { type: 'place'; card: number; district: District }
  /** Moves a wild that is already on the table. */
  | { type: 'move'; card: number; district: District }
  | {
      type: 'play';
      card: number;
      /** The colour to collect rent for. */
      district: District | null;
      target: number | null;
      take: number | null;
      give: number | null;
      pile: number | null;
      /** Double rent cards to play with a rent card. */
      doubles: number[];
    }
  | { type: 'end'; discards: number[] }
  /** `target` is only for whoever played the card: whose No way they answer. */
  | { type: 'accept'; target: number | null }
  | { type: 'noWay'; target: number | null }
  | { type: 'pay'; cards: number[] };

export interface View
  extends Pick<
    State,
    'banks' | 'piles' | 'turn' | 'playsLeft' | 'pending' | 'goal' | 'won' | 'left' | 'news'
  > {
  hand: number[];
  /** How many cards everyone holds, by seat. */
  counts: number[];
  drawLeft: number;
  /** The last card on the play pile. */
  played: number | null;
  /** Once the match is over. */
  tally: Tally[] | null;
}

const at = <T>(items: T[], seat: number) => items[seat] as T;

/** Who has to answer: the player it is used on, or whoever used it after a No way. */
export const answererOf = ({ by }: Pending, { seat, noWays }: Pending['open'][number]) =>
  noWays % 2 === 0 ? seat : by;

function report(state: State, item: NewsItem) {
  const id = (state.news.at(-1)?.id ?? 0) + 1;
  state.news = [...state.news, { ...item, id }].slice(-NEWS_KEPT);
}

const seatsIn = ({ hands, left }: State) =>
  hands.flatMap((_, seat) => (left.includes(seat) ? [] : [seat]));

function nextSeat(state: State) {
  let seat = state.turn;
  do seat = (seat + 1) % state.hands.length;
  while (state.left.includes(seat));
  return seat;
}

function draw(state: State, seat: number, count: number, random: Random) {
  let drawn = 0;
  for (; drawn < count; drawn++) {
    if (state.drawPile.length === 0 && state.playPile.length > 0) {
      state.drawPile = random.shuffle(state.playPile);
      state.playPile = [];
      report(state, { type: 'reshuffle' });
    }
    const card = state.drawPile.pop();
    if (card === undefined) break;
    at(state.hands, seat).push(card);
  }
  if (drawn > 0) report(state, { type: 'draw', seat, count: drawn });
}

function checkWin(state: State) {
  const { turn, goal } = state;
  if (state.won || completeIn(at(state.piles, turn)).length < goal) return;
  state.won = [turn];
  state.pending = null;
  report(state, { type: 'win', seat: turn });
}

function beginTurn(state: State, seat: number, random: Random) {
  state.turn = seat;
  state.turnsTaken++;
  state.playsLeft = PLAYS;
  // Their last set may have been completed in someone else's turn.
  checkWin(state);
  if (state.won) return;
  draw(state, seat, at(state.hands, seat).length === 0 ? DRAW_WHEN_EMPTY : DRAW, random);
}

/** The rulebook has no end for this: every card is on the table, and nobody can do anything. */
function endStuck(state: State) {
  const scores = state.piles.map(
    (piles, seat) => completeIn(piles).length * 1000 + totalOf(at(state.banks, seat)),
  );
  const seats = seatsIn(state);
  const best = Math.max(...seats.map((seat) => at(scores, seat)));
  state.won = seats.filter((seat) => scores[seat] === best);
  report(state, { type: 'stuck', winners: state.won });
}

function removeFrom(cards: number[], card: number) {
  const index = cards.indexOf(card);
  if (index >= 0) cards.splice(index, 1);
  return index >= 0;
}

/** What was built on a set that isn't complete any more goes to the bank. */
function settle(state: State, seat: number) {
  const { piles, loose } = tidy(at(state.piles, seat));
  state.piles[seat] = piles;
  at(state.banks, seat).push(...loose);
}

function addPlace(state: State, seat: number, card: number, chosen?: District) {
  const piles = at(state.piles, seat);
  const district = chosen ?? bestDistrict(piles, card);
  piles.push({ id: state.nextId++, district, cards: [card], terrace: null, tower: null });
  settle(state, seat);
  return district;
}

/** Takes cards that someone has on the table, wherever they are. */
function takeFromTable(state: State, seat: number, cards: number[]) {
  for (const card of cards) {
    if (removeFrom(at(state.banks, seat), card)) continue;
    for (const pile of at(state.piles, seat)) {
      removeFrom(pile.cards, card);
      if (pile.terrace === card) pile.terrace = null;
      if (pile.tower === card) pile.tower = null;
    }
  }
  settle(state, seat);
}

function spend(state: State, seat: number, cards: number[]) {
  if (state.playsLeft < cards.length) {
    throw new IllegalMove(
      state.playsLeft === 0
        ? `You can play ${PLAYS} cards in a turn. End your turn.`
        : 'You have only one play left.',
    );
  }
  for (const card of cards) removeFrom(at(state.hands, seat), card);
  state.playsLeft -= cards.length;
}

/** Finds a card on the table that isn't in a complete set. */
function findLoose(state: State, seat: number, card: number | null) {
  const pile = at(state.piles, seat).find(({ cards }) => card !== null && cards.includes(card));
  if (!pile || card === null) throw new IllegalMove('Choose a place on the table.');
  if (isComplete(pile)) throw new IllegalMove('Complete sets are safe.');
  return { card, pile };
}

const ownerOf = (state: State, isTheirs: (pile: Pile) => boolean) =>
  state.piles.findIndex((piles) => piles.some(isTheirs));

/** Everyone it is used on has to answer, even if they can do nothing about it. */
function ask(state: State, effect: Effect, victims: number[]) {
  const open = victims.filter((seat) => {
    const isBroke =
      effect.type === 'charge' &&
      payableFrom(at(state.banks, seat), at(state.piles, seat)).length === 0;
    if (isBroke) report(state, { type: 'broke', seat });
    return !isBroke;
  });
  if (open.length === 0) return;
  state.pending = {
    id: state.nextId++,
    by: state.turn,
    effect,
    open: open.map((seat) => ({ seat, noWays: 0 })),
  };
}

type Play = Move & { type: 'play' };

function requireTarget(state: State, { target }: Play) {
  if (target === null || target === state.turn || !seatsIn(state).includes(target)) {
    throw new IllegalMove('Choose another player.');
  }
  return target;
}

function charge(
  state: State,
  cards: number[],
  victim: number | null,
  effect: Omit<Effect & { type: 'charge' }, 'type'>,
) {
  const { turn: seat } = state;
  spend(state, seat, cards);
  state.playPile.push(...cards);
  report(state, { type: 'charge', seat, cards, victim, ...effect });
  const others = seatsIn(state).filter((other) => other !== seat);
  ask(state, { type: 'charge', ...effect }, victim === null ? others : [victim]);
}

function playRent(state: State, move: Play) {
  const { card, district, doubles } = move;
  const { turn: seat } = state;
  const about = cardOf(card);
  if (district === null || !districtsOf(card).includes(district)) {
    throw new IllegalMove('Choose a colour that is on the card.');
  }
  const rents = at(state.piles, seat)
    .filter((pile) => pile.district === district)
    .map(rentOf);
  const rent = Math.max(0, ...rents);
  if (rent === 0) throw new IllegalMove('You have nothing to collect rent for there.');
  const hand = at(state.hands, seat);
  const areDoubles = doubles.every((one) => hand.includes(one) && isAction(one, 'double'));
  if (!areDoubles || new Set(doubles).size !== doubles.length) {
    throw new IllegalMove("You don't have that card.");
  }
  const victim = about.type === 'rent' && about.isForOne ? requireTarget(state, move) : null;
  const amount = rent * 2 ** doubles.length;
  charge(state, [card, ...doubles], victim, { why: 'rent', amount, district });
}

function playTaking(state: State, move: Play, how: Taking) {
  const { turn: seat, piles } = state;
  const { card } = move;
  const isWanted = (pile: Pile) =>
    how === 'takeover'
      ? pile.id === move.pile
      : move.take !== null && pile.cards.includes(move.take);
  const victim = ownerOf(state, isWanted);
  const pile = piles[victim]?.find(isWanted);
  if (!pile || victim === seat) throw new IllegalMove('Choose something from another player.');
  let effect: Effect;
  if (how === 'takeover') {
    if (!isComplete(pile)) throw new IllegalMove("That set isn't complete.");
    effect = { type: 'takeover', pile: pile.id };
  } else {
    const { card: take } = findLoose(state, victim, move.take);
    effect =
      how === 'swipe'
        ? { type: 'swipe', take }
        : { type: 'swap', take, give: findLoose(state, seat, move.give).card };
  }
  spend(state, seat, [card]);
  state.playPile.push(card);
  report(state, { type: 'want', seat, victim, card, how, ...cardsIn(pile, effect) });
  ask(state, effect, [victim]);
}

const cardsIn = (pile: Pile, effect: Effect) => ({
  district: pile.district,
  take: effect.type === 'swipe' || effect.type === 'swap' ? [effect.take] : [...pile.cards],
  give: effect.type === 'swap' ? effect.give : null,
});

function playCard(state: State, move: Play, random: Random) {
  const { card } = move;
  const { turn: seat } = state;
  const about = cardOf(card);
  if (about.type === 'rent') {
    playRent(state, move);
    return;
  }
  if (about.type !== 'action') throw new IllegalMove('That card goes on the table.');
  const { action } = about;
  switch (action) {
    case 'fresh':
      spend(state, seat, [card]);
      state.playPile.push(card);
      report(state, { type: 'fresh', seat, card });
      draw(state, seat, DRAW, random);
      return;
    case 'party':
      charge(state, [card], null, { why: 'party', amount: PARTY, district: null });
      return;
    case 'payUp': {
      const victim = requireTarget(state, move);
      charge(state, [card], victim, { why: 'payUp', amount: PAY_UP, district: null });
      return;
    }
    case 'terrace':
    case 'tower': {
      const pile = at(state.piles, seat).find(({ id }) => id === move.pile);
      if (!pile || !canBuild(pile, action)) {
        throw new IllegalMove(`You can't put a ${action} there.`);
      }
      spend(state, seat, [card]);
      pile[action] = card;
      report(state, { type: 'build', seat, card, district: pile.district });
      return;
    }
    case 'double':
      throw new IllegalMove('Play it together with a rent card.');
    case 'noWay':
      throw new IllegalMove('Keep it for when someone does something to you.');
    default:
      playTaking(state, move, action);
  }
}

function moveWild(state: State, card: number, district: District) {
  const { turn: seat } = state;
  const pile = at(state.piles, seat).find(({ cards }) => cards.includes(card));
  if (!pile) throw new IllegalMove("That card isn't on your side of the table.");
  if (!districtsOf(card).includes(district) || pile.district === district) {
    throw new IllegalMove("You can't move it there.");
  }
  if (buildingsOn(pile).length > 0) {
    throw new IllegalMove("A set with a terrace can't be broken up.");
  }
  removeFrom(pile.cards, card);
  addPlace(state, seat, card, district);
  // Trying things out should not fill the log.
  const last = state.news.at(-1);
  if (last?.type === 'move' && last.card === card) last.district = district;
  else report(state, { type: 'move', seat, card, district });
}

function endTurn(state: State, discards: number[], random: Random) {
  const hand = at(state.hands, state.turn);
  const extra = Math.max(0, hand.length - HAND_LIMIT);
  const areTheirs = discards.every((card) => hand.includes(card));
  if (!areTheirs || new Set(discards).size !== extra || discards.length !== extra) {
    throw new IllegalMove(
      extra === 0
        ? `You can keep up to ${HAND_LIMIT} cards.`
        : `Choose ${extra} ${extra === 1 ? 'card' : 'cards'} to put under the draw pile.`,
    );
  }
  for (const card of discards) removeFrom(hand, card);
  if (extra > 0) {
    state.drawPile.unshift(...discards);
    report(state, { type: 'discard', seat: state.turn, count: extra });
  }
  const { hands, drawPile, playPile } = state;
  const areCardsLeft = [...hands, drawPile, playPile].some((cards) => cards.length > 0);
  state.idleTurns = areCardsLeft ? 0 : state.idleTurns + 1;
  // Everyone can still move their wilds once.
  if (state.idleTurns > seatsIn(state).length) endStuck(state);
  else beginTurn(state, nextSeat(state), random);
}

function close(state: State, pending: Pending, seat: number) {
  pending.open = pending.open.filter((one) => one.seat !== seat);
  if (pending.open.length === 0) state.pending = null;
}

function pay(state: State, pending: Pending, seat: number, cards: number[]) {
  const { by, effect } = pending;
  if (effect.type !== 'charge') throw new IllegalMove('There is nothing to pay.');
  const payable = payableFrom(at(state.banks, seat), at(state.piles, seat));
  const areTheirs = cards.every((card) => payable.includes(card));
  if (!areTheirs || new Set(cards).size !== cards.length) {
    throw new IllegalMove("You can't pay with that.");
  }
  const paid = totalOf(cards);
  if (paid < effect.amount && cards.length < payable.length) {
    throw new IllegalMove(`You have to pay ${effect.amount}.`);
  }
  takeFromTable(state, seat, cards);
  // The places that need no choice come first, so that the wilds go where they help.
  const places = cards.filter(isPlace);
  places.sort((a, b) => districtsOf(a).length - districtsOf(b).length);
  for (const card of places) addPlace(state, by, card);
  at(state.banks, by).push(...cards.filter((card) => !isPlace(card)));
  at(state.tally, seat).paid += paid;
  at(state.tally, by).collected += paid;
  report(state, { type: 'paid', seat, to: by, cards });
  close(state, pending, seat);
}

/** They take what they wanted from this seat. */
function carryOut(state: State, { by, effect }: Pending, victim: number) {
  if (effect.type === 'charge') throw new IllegalMove('Choose what to pay with.');
  const isWanted = (pile: Pile) =>
    effect.type === 'takeover' ? pile.id === effect.pile : pile.cards.includes(effect.take);
  const pile = at(state.piles, victim).find(isWanted) as Pile;
  const news = { seat: by, victim, how: effect.type, ...cardsIn(pile, effect) };
  if (effect.type === 'takeover') {
    state.piles[victim] = at(state.piles, victim).filter((one) => one !== pile);
    at(state.piles, by).push(pile);
  } else {
    takeFromTable(state, victim, [effect.take]);
    if (effect.type === 'swap') {
      takeFromTable(state, by, [effect.give]);
      addPlace(state, victim, effect.give);
    }
    addPlace(state, by, effect.take);
  }
  at(state.tally, by).taken += news.take.length;
  report(state, { type: 'took', ...news });
}

/** Either they accept what is done to them, or whoever did it accepts their No way. */
function accept(state: State, pending: Pending, one: Pending['open'][number]) {
  if (answererOf(pending, one) === one.seat) carryOut(state, pending, one.seat);
  close(state, pending, one.seat);
}

function answer(state: State, pending: Pending, seat: number, move: Move) {
  if (move.type !== 'accept' && move.type !== 'noWay' && move.type !== 'pay') {
    throw new IllegalMove('Answer first.');
  }
  const about = seat === pending.by && move.type !== 'pay' ? move.target : seat;
  const one = pending.open.find((open) => open.seat === about);
  if (!one || answererOf(pending, one) !== seat) throw new IllegalMove('Nothing to answer there.');
  if (move.type === 'pay') {
    pay(state, pending, seat, move.cards);
  } else if (move.type === 'accept') {
    accept(state, pending, one);
  } else {
    const card = at(state.hands, seat).find((id) => isAction(id, 'noWay'));
    if (card === undefined) throw new IllegalMove(`You don't have a ${ACTIONS.noWay.name} card.`);
    removeFrom(at(state.hands, seat), card);
    state.playPile.push(card);
    one.noWays++;
    at(state.tally, seat).noWays++;
    const other = seat === pending.by ? one.seat : pending.by;
    report(state, { type: 'noWay', seat, other, card });
  }
}

/** Reports new sets and a win, after anything that may have moved cards. */
function finish(old: State, state: State) {
  for (const [seat, piles] of state.piles.entries()) {
    const before = completeIn(at(old.piles, seat));
    for (const district of completeIn(piles)) {
      if (!before.includes(district)) report(state, { type: 'complete', seat, district });
    }
  }
  checkWin(state);
  return state;
}

function winners(state: State) {
  if (state.won) return state.won;
  const seats = seatsIn(state);
  return seats.length === 1 ? seats : null;
}

function active(state: State) {
  if (winners(state)) return [];
  const { pending } = state;
  if (!pending) return [state.turn];
  return [...new Set(pending.open.map((one) => answererOf(pending, one)))];
}

function leave(state: State, seat: number, random: Random) {
  state.left.push(seat);
  state.playPile.push(
    ...at(state.hands, seat),
    ...at(state.banks, seat),
    ...at(state.piles, seat).flatMap((pile) => [...pile.cards, ...buildingsOn(pile)]),
  );
  state.hands[seat] = [];
  state.banks[seat] = [];
  state.piles[seat] = [];
  report(state, { type: 'leave', seat });
  if (state.pending?.by === seat) state.pending = null;
  else if (state.pending) close(state, state.pending, seat);
  if (state.turn === seat && !winners(state)) beginTurn(state, nextSeat(state), random);
}

const isCard = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < DECK.length * 2;
const areCards = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length <= DECK.length * 2 && value.every(isCard);
const numberFrom = (value: unknown) => (Number.isInteger(value) ? (value as number) : null);
const districtFrom = (value: unknown) => DISTRICTS.find((district) => district === value) ?? null;

export const dibs: Game<State, Move, View> = {
  id: 'dibs',
  name: 'Dibs',
  description:
    'Collect parts of town, charge each other rent, and take what you want. The first with 3 complete sets wins.',
  minPlayers: 2,
  maxPlayers: 10,
  playersFor: ({ doubleGame }) => ({ min: 2, max: doubleGame ? MOST_WITH_ONE_DECK : 10 }),
  spectators: true,
  options: OPTIONS,
  stats: [
    { id: 'collected', name: 'Collected from others', show: 'total' },
    { id: 'taken', name: 'Places taken', show: 'total' },
    { id: 'noWays', name: 'No ways played', show: 'total' },
  ],
  version: 1,

  setup(playerCount, random, options) {
    const isDouble = options.doubleGame === true;
    const decks = isDouble || playerCount > MOST_WITH_ONE_DECK ? 2 : 1;
    const cards = random.shuffle(Array.from({ length: DECK.length * decks }, (_, id) => id));
    const everyone = <T>(value: () => T) => Array.from({ length: playerCount }, value);
    const state: State = {
      hands: everyone(() => cards.splice(0, HAND_SIZE)),
      banks: everyone(() => []),
      piles: everyone(() => []),
      drawPile: cards,
      playPile: [],
      turn: 0,
      playsLeft: 0,
      pending: null,
      goal: isDouble ? 6 : 3,
      won: null,
      idleTurns: 0,
      left: [],
      nextId: 1,
      turnsTaken: 0,
      turnSeconds: Number(options.turnSeconds ?? 0),
      tally: everyone(() => ({ collected: 0, paid: 0, taken: 0, noWays: 0 })),
      news: [],
    };
    const first = random.int(playerCount);
    report(state, { type: 'start', seat: first });
    beginTurn(state, first, random);
    return state;
  },

  active,
  turn: (state) => (winners(state) ? [] : [state.turn]),

  parseMove(input): Move | undefined {
    if (typeof input !== 'object' || input === null) return;
    const { type, card, cards, discards, doubles = [], ...rest } = input as Record<string, unknown>;
    const district = districtFrom(rest.district);
    const target = numberFrom(rest.target);
    switch (type) {
      case 'bank':
        return isCard(card) ? { type, card } : undefined;
      case 'place':
      case 'move':
        return isCard(card) && district ? { type, card, district } : undefined;
      case 'play': {
        if (!isCard(card) || !areCards(doubles)) return;
        const [take, give] = [numberFrom(rest.take), numberFrom(rest.give)];
        return { type, card, district, target, take, give, pile: numberFrom(rest.pile), doubles };
      }
      case 'end':
        return areCards(discards) ? { type, discards } : undefined;
      case 'accept':
      case 'noWay':
        return { type, target };
      case 'pay':
        return areCards(cards) ? { type, cards } : undefined;
    }
  },

  applyMove(old, seat, move, random) {
    const state = structuredClone(old);
    if (state.pending) {
      answer(state, state.pending, seat, move);
      return finish(old, state);
    }
    if (move.type === 'accept' || move.type === 'noWay' || move.type === 'pay') {
      throw new IllegalMove('There is nothing to answer.');
    }
    if (move.type === 'end') {
      endTurn(state, move.discards, random);
      return state;
    }
    if (move.type === 'move') {
      moveWild(state, move.card, move.district);
      return finish(old, state);
    }
    const { card } = move;
    if (!at(state.hands, seat).includes(card)) throw new IllegalMove("You don't have that card.");
    if (move.type === 'bank') {
      if (isPlace(card)) throw new IllegalMove("Places can't go in the bank.");
      spend(state, seat, [card]);
      at(state.banks, seat).push(card);
      report(state, { type: 'bank', seat, card });
    } else if (move.type === 'place') {
      if (!isPlace(card) || !districtsOf(card).includes(move.district)) {
        throw new IllegalMove(`${nameOf(card)} can't go there.`);
      }
      spend(state, seat, [card]);
      const district = addPlace(state, seat, card, move.district);
      report(state, { type: 'place', seat, card, district });
    } else {
      playCard(state, move, random);
    }
    return finish(old, state);
  },

  leave(old, seat, random) {
    const state = structuredClone(old);
    leave(state, seat, random);
    return state;
  },

  // Named one by one, so a secret added to the state is never sent by accident.
  viewFor: (state, seat) => ({
    banks: state.banks,
    piles: state.piles,
    turn: state.turn,
    playsLeft: state.playsLeft,
    pending: state.pending,
    goal: state.goal,
    won: state.won,
    left: state.left,
    news: state.news,
    hand: state.hands[seat] ?? [],
    counts: state.hands.map((hand) => hand.length),
    drawLeft: state.drawPile.length,
    played: state.playPile.at(-1) ?? null,
    tally: winners(state) ? state.tally : null,
  }),

  winners,
  statsFor: ({ tally }) =>
    tally.map(({ collected, taken, noWays }) => ({ collected, taken, noWays })),

  countdowns(state) {
    const { turnSeconds, turnsTaken, pending } = state;
    if (!turnSeconds || winners(state)) return [];
    const turn = { id: `turn-${turnsTaken}`, seconds: turnSeconds };
    if (!pending) return [turn];
    // A No way gives everyone who still has to answer new time.
    const noWays = pending.open.reduce((sum, one) => sum + one.noWays, 0);
    return [turn, { id: `answer-${pending.id}-${noWays}`, seconds: ANSWER_SECONDS }];
  },

  timeUp(old, random) {
    const state = structuredClone(old);
    const { pending, turn } = state;
    if (!pending) {
      report(state, { type: 'timeout', seat: turn });
      const hand = at(state.hands, turn);
      const worth = (card: number) => (isJoker(card) ? Number.POSITIVE_INFINITY : worthOf(card));
      const lowest = [...hand].sort((a, b) => (worth(a) < worth(b) ? -1 : 1));
      endTurn(state, lowest.slice(0, Math.max(0, hand.length - HAND_LIMIT)), random);
      return state;
    }
    for (const seat of active(state)) report(state, { type: 'timeout', seat });
    for (const one of [...pending.open]) {
      const { seat } = one;
      if (pending.effect.type === 'charge' && answererOf(pending, one) === seat) {
        const banked = suggestPayment(
          at(state.banks, seat),
          at(state.piles, seat),
          pending.effect.amount,
        );
        pay(state, pending, seat, banked);
      } else {
        accept(state, pending, one);
      }
    }
    return finish(old, state);
  },
};

export type { Action, District };

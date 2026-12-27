import { type Game, IllegalMove, type Random } from '@vibey/engine';
import {
  type ACTIONS,
  COLORS,
  createCards,
  isNumber,
  matches,
  type NUMBERS,
  type WILDS,
} from './cards.ts';

export type Color = (typeof COLORS)[number];
export type Face = (typeof NUMBERS)[number] | (typeof ACTIONS)[number] | (typeof WILDS)[number];

export interface Card {
  id: number;
  /** Null for wild cards. */
  color: Color | null;
  face: Face;
}

/** What the latest move did, so that everyone can follow the game. */
export type News = {
  seat: number;
  /** Who missed their turn because of it, and how many cards they took. */
  missed: { seat: number; took: number } | null;
} & (
  | { type: 'play'; card: Card; color: Color }
  | { type: 'draw'; count: number }
  | { type: 'keep' }
);

export interface State {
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
  news: News | null;
}

export type Move = { type: 'play'; card: number; color: Color | null } | { type: 'draw' | 'keep' };

export interface View {
  hand: Card[];
  /** The ids of the cards this player can play now. Empty when it isn't their turn. */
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
  drawLeft: number;
  news: News | null;
  /** Everyone's cards, once the game is over. */
  allHands: Card[][] | null;
}

const HAND_SIZE = 7;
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

function playableIn(state: State, seat: number): number[] {
  if (winners(state) || state.turn !== seat) return [];
  return handOf(state, seat)
    .filter((card) => state.drawn === null || card.id === state.drawn)
    .filter((card) => matches(card, topOf(state), state.color))
    .map((card) => card.id);
}

function winners({ hands }: State) {
  const winner = hands.findIndex((hand) => hand.length === 0);
  return winner < 0 ? null : [winner];
}

function play(state: State, seat: number, id: number, chosen: Color | null, random: Random) {
  const hand = handOf(state, seat);
  const card = hand.find((held) => held.id === id);
  if (!card) throw new IllegalMove("You don't have that card.");
  if (state.drawn !== null && id !== state.drawn) {
    throw new IllegalMove('You can only play the card you just drew.');
  }
  if (!matches(card, topOf(state), state.color)) {
    throw new IllegalMove("That card doesn't match.");
  }
  const color = card.color ?? chosen;
  if (!color) throw new IllegalMove('Choose a colour for your wild card.');

  state.hands[seat] = hand.filter((held) => held !== card);
  state.discardPile.push(card);
  state.color = color;
  if (card.face === 'reverse') state.direction = state.direction === 1 ? -1 : 1;

  const takes = card.face === 'draw two' ? 2 : card.face === 'wild draw four' ? 4 : 0;
  // With 2 players, a reverse works like a skip.
  const isSkip = card.face === 'skip' || (card.face === 'reverse' && state.hands.length === 2);
  let missed: News['missed'] = null;
  if (takes > 0 || isSkip) {
    const victim = seatAfter(state);
    missed = { seat: victim, took: draw(state, victim, takes, random).length };
  }
  state.news = { type: 'play', seat, card, color, missed };
  endTurn(state, missed ? 2 : 1);
}

function endTurn(state: State, steps = 1) {
  state.turn = seatAfter(state, steps);
  state.drawn = null;
}

export const moja: Game<State, Move, View> = {
  id: 'moja',
  name: 'Moja',
  description: 'Match the colour or the number, and be the first to get rid of your cards.',
  minPlayers: 2,
  maxPlayers: 10,
  version: 1,
  setup(playerCount, random) {
    const pile = random.shuffle(createCards(playerCount >= TWO_DECKS_FROM ? 2 : 1));
    const hands = Array.from({ length: playerCount }, () => pile.splice(0, HAND_SIZE));
    // Nobody has seen the pile, so leaving the cards passed over where they are gives nothing away.
    const [first] = pile.splice(pile.findIndex(isNumber), 1) as [Card];
    return {
      hands,
      drawPile: pile,
      discardPile: [first],
      color: first.color as Color,
      turn: 0,
      direction: 1,
      drawn: null,
      news: null,
    };
  },
  active: (state) => (winners(state) ? [] : [state.turn]),
  parseMove(input) {
    const { type, card, color = null } = (input ?? {}) as Record<string, unknown>;
    if (type === 'draw' || type === 'keep') return { type };
    if (type !== 'play' || typeof card !== 'number') return;
    if (color !== null && !COLORS.includes(color as Color)) return;
    return { type, card, color: color as Color | null };
  },
  applyMove(old, seat, move, random) {
    const state = structuredClone(old);
    if (move.type === 'play') {
      play(state, seat, move.card, move.color, random);
    } else if (move.type === 'keep') {
      if (state.drawn === null) throw new IllegalMove('Play a card or draw one.');
      state.news = { type: 'keep', seat, missed: null };
      endTurn(state);
    } else {
      if (state.drawn !== null) throw new IllegalMove('You have already drawn a card.');
      const [card] = draw(state, seat, 1, random);
      state.news = { type: 'draw', seat, count: card ? 1 : 0, missed: null };
      if (card && matches(card, topOf(state), state.color)) state.drawn = card.id;
      else endTurn(state);
    }
    return state;
  },
  viewFor: (state, seat) => ({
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
    news: state.news,
    allHands: winners(state) ? state.hands : null,
  }),
  winners,
};

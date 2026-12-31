import { IllegalMove, type Random } from '@vibey/engine';
import type { Hand, State } from './index.ts';
import { addToLog } from './log.ts';
import { RESOURCES } from './map.ts';

/** Everything that can be traded. Catch-up tokens stand for no resource, and can't be built with. */
export const GOODS = [...RESOURCES, 'token'] as const;
export type Good = (typeof GOODS)[number];
/** Resources, and tokens if there are any. */
export type Goods = Hand & { token?: number };

export const describeGood = (count: number, good: Good) =>
  `${count} ${good === 'token' && count !== 1 ? 'tokens' : good}`;

/** What a player has to trade. */
export const goodsOf = ({ hands, tokens }: State, seat: number) => ({
  ...(hands[seat] as Hand),
  token: tokens?.[seat] ?? 0,
});

/** What everyone else holds all together. */
export function heldByOthers(state: State, seat: number): Goods {
  const others = [...state.hands.keys()].filter((other) => other !== seat);
  const sumOf = (good: Good) => others.reduce((sum, other) => sum + goodsOf(state, other)[good], 0);
  return Object.fromEntries(GOODS.map((good) => [good, sumOf(good)])) as Goods;
}

export function addTokens(state: State, seat: number, count: number) {
  if (count === 0) return;
  state.tokens ??= state.hands.map(() => 0);
  state.tokens[seat] = (state.tokens[seat] ?? 0) + count;
}

/** Cards changing hands, as seen by the player whose turn it is. */
export interface Terms {
  give: Goods;
  get: Goods;
}

/**
 * An offer never changes, so nobody can agree to something that changed a moment before they
 * clicked. Players can change their answer for as long as it is open.
 */
export interface Offer extends Terms {
  id: number;
  /** By seat. Null until they answer. A counter is a suggested change to the terms. */
  replies: (Reply | null)[];
}

/** The same, with whom the offer can't reach because one of the two blocked the other. */
export interface SeenOffer extends Terms {
  id: number;
  replies: (Reply | { type: 'blocked' } | null)[];
}

export const MOST_OFFERS = 3;

export type Reply = { type: 'accept' } | { type: 'decline' } | { type: 'counter'; terms: Terms };

export type TradeMove =
  | { type: 'offer'; terms: Terms }
  /** Null takes an earlier answer back. */
  | { type: 'reply'; offer: number; reply: Reply | null }
  /** Trades with a player who agreed to exactly these terms. */
  | { type: 'deal'; offer: number; seat: number; terms: Terms }
  | { type: 'cancel'; offer: number }
  /** Stops or allows trades with someone, at any time. */
  | { type: 'block'; seat: number; isBlocked: boolean };

export function parseHand(input: unknown): Hand | undefined {
  const hand = {} as Hand;
  for (const resource of RESOURCES) {
    const count = (input as Partial<Hand> | null)?.[resource];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) return;
    hand[resource] = count;
  }
  return hand;
}

function parseGoods(input: unknown): Goods | undefined {
  const hand = parseHand(input);
  const { token = 0 } = (input ?? {}) as { token?: unknown };
  if (typeof token !== 'number' || !Number.isInteger(token) || token < 0) return;
  return hand && token > 0 ? { ...hand, token } : hand;
}

export function parseTerms(input: unknown): Terms | undefined {
  const { give, get } = (input ?? {}) as Record<string, unknown>;
  const [giving, getting] = [parseGoods(give), parseGoods(get)];
  return giving && getting && { give: giving, get: getting };
}

function parseReply(input: unknown): Reply | undefined {
  const { type, terms } = (input ?? {}) as Record<string, unknown>;
  if (type === 'accept' || type === 'decline') return { type };
  const suggested = type === 'counter' && parseTerms(terms);
  if (suggested) return { type: 'counter', terms: suggested };
}

export function parseTradeMove(input: unknown): TradeMove | undefined {
  const { type, offer, seat, ...rest } = (input ?? {}) as Record<string, unknown>;
  if (type === 'offer') {
    const terms = parseTerms(rest.terms);
    return terms && { type, terms };
  }
  if (type === 'block') {
    const { isBlocked } = rest;
    return typeof seat === 'number' && typeof isBlocked === 'boolean'
      ? { type, seat, isBlocked }
      : undefined;
  }
  if (typeof offer !== 'number') return;
  if (type === 'cancel') return { type, offer };
  if (type === 'deal') {
    const terms = parseTerms(rest.terms);
    return terms && typeof seat === 'number' ? { type, offer, seat, terms } : undefined;
  }
  if (type === 'reply' && rest.reply === null) return { type, offer, reply: null };
  const reply = type === 'reply' && parseReply(rest.reply);
  if (reply) return { type: 'reply', offer, reply };
}

export const canPay = (goods: Goods | undefined, cost: Goods) =>
  GOODS.every((good) => (goods?.[good] ?? 0) >= (cost[good] ?? 0));

/** Both sides must give something, and never the same thing. */
export const isFairTrade = ({ give, get }: Terms) =>
  GOODS.some((good) => give[good]) &&
  GOODS.some((good) => get[good]) &&
  GOODS.every((good) => !give[good] || !get[good]);

/** Whether the bank takes this: each good in multiples of its rate, for one resource each time. */
export function isBankTrade({ give, get }: Terms, rates: Record<Good, number>) {
  const isExact = GOODS.every((good) => (give[good] ?? 0) % rates[good] === 0);
  const worth = GOODS.reduce((sum, good) => sum + (give[good] ?? 0) / rates[good], 0);
  const wanted = RESOURCES.reduce((sum, resource) => sum + get[resource], 0);
  return isExact && !get.token && worth === wanted && isFairTrade({ give, get });
}

const isSame = (a: Goods, b: Goods) => GOODS.every((good) => (a[good] ?? 0) === (b[good] ?? 0));

const areBlocked = ({ blocked }: State, seat: number, other: number) =>
  Boolean(blocked?.[seat]?.includes(other) || blocked?.[other]?.includes(seat));

/** The offers this seat may see. Whoever blocked the other, neither sees the other's. */
export const offersFor = (state: State, seat: number): SeenOffer[] =>
  areBlocked(state, seat, state.turn)
    ? []
    : state.offers.map(({ id, give, get, replies }) => ({
        id,
        give,
        get,
        replies: replies.map((reply, player) =>
          areBlocked(state, player, state.turn) ? { type: 'blocked' } : reply,
        ),
      }));

/** Closes offers their maker can't pay any more, and takes back answers of others who can't. */
export function updateOffers(state: State) {
  state.offers = state.offers.filter(({ give }) => canPay(goodsOf(state, state.turn), give));
  for (const offer of state.offers) {
    offer.replies = offer.replies.map((reply, seat) => {
      if (!reply || reply.type === 'decline') return reply;
      const { get } = reply.type === 'counter' ? reply.terms : offer;
      return canPay(goodsOf(state, seat), get) ? reply : null;
    });
  }
}

function checkTerms(state: State, other: number | null, terms: Terms) {
  if (!isFairTrade(terms)) {
    throw new IllegalMove('Both sides must give something, and not the same thing.');
  }
  if (!canPay(goodsOf(state, state.turn), terms.give)) {
    throw new IllegalMove("The player whose turn it is doesn't have those cards.");
  }
  if (other !== null && !canPay(goodsOf(state, other), terms.get)) {
    throw new IllegalMove("You don't have those cards.");
  }
}

function trade(state: State, other: number, terms: Terms) {
  checkTerms(state, other, terms);
  const [mine, theirs] = [state.hands[state.turn] as Hand, state.hands[other] as Hand];
  for (const resource of RESOURCES) {
    const change = terms.get[resource] - terms.give[resource];
    mine[resource] += change;
    theirs[resource] -= change;
  }
  const tokens = (terms.get.token ?? 0) - (terms.give.token ?? 0);
  addTokens(state, state.turn, tokens);
  addTokens(state, other, -tokens);
  addToLog(state, { type: 'trade', seat: state.turn, other, ...terms });
}

function block(state: State, seat: number, other: number, isBlocked: boolean) {
  if (seat === other || !state.hands[other]) throw new IllegalMove('Choose another player.');
  state.blocked ??= state.hands.map(() => []);
  const others = (state.blocked[seat] ?? []).filter((one) => one !== other);
  state.blocked[seat] = isBlocked ? [...others, other] : others;
  // An answer from before must not count once they can trade again.
  for (const { replies } of state.offers) {
    if (seat === state.turn) replies[other] = null;
    if (other === state.turn) replies[seat] = null;
  }
}

/** Applies a trade move to a state that may be changed. Returns whether cards changed hands. */
export function applyTradeMove(
  state: State,
  seat: number,
  move: TradeMove,
  random: Random,
): boolean {
  if (move.type === 'block') {
    block(state, seat, move.seat, move.isBlocked);
    return false;
  }
  if ((move.type === 'reply') === (seat === state.turn)) {
    throw new IllegalMove(
      move.type === 'reply' ? "You can't answer your own offer." : "It isn't your turn.",
    );
  }
  if (move.type === 'offer') {
    if (state.phase.name !== 'building') throw new IllegalMove("You can't trade now.");
    if (state.offers.length >= MOST_OFFERS) {
      throw new IllegalMove(`You can have ${MOST_OFFERS} open offers. Withdraw one first.`);
    }
    checkTerms(state, null, move.terms);
    if (!canPay(heldByOthers(state, seat), move.terms.get)) {
      throw new IllegalMove('The other players have too few of those cards.');
    }
    state.offers.push({
      ...move.terms,
      id: random.int(2 ** 32),
      replies: state.hands.map(() => null),
    });
    return false;
  }

  const offer = state.offers.find(({ id }) => id === move.offer);
  const close = () => {
    state.offers = state.offers.filter((other) => other !== offer);
  };
  if (!offer || (move.type === 'reply' && areBlocked(state, seat, state.turn))) {
    throw new IllegalMove('That offer is no longer open.');
  }
  if (move.type === 'cancel') {
    close();
    return false;
  }
  if (move.type === 'deal') {
    const reply = areBlocked(state, move.seat, seat) ? null : offer.replies[move.seat];
    const agreed = reply?.type === 'counter' ? reply.terms : reply?.type === 'accept' && offer;
    if (!agreed) throw new IllegalMove("That player hasn't agreed to trade.");
    if (!isSame(agreed.give, move.terms.give) || !isSame(agreed.get, move.terms.get)) {
      throw new IllegalMove('They just changed their answer. Look at it again.');
    }
    trade(state, move.seat, agreed);
    close();
    return true;
  }
  const { reply } = move;
  if (reply?.type === 'accept') checkTerms(state, seat, offer);
  if (reply?.type === 'counter') checkTerms(state, seat, reply.terms);
  // With two players there is nobody else to choose, so accepting completes the trade.
  if (reply?.type === 'accept' && state.hands.length === 2) {
    trade(state, seat, { give: offer.give, get: offer.get });
    close();
    return true;
  }
  offer.replies[seat] = reply;
  return false;
}

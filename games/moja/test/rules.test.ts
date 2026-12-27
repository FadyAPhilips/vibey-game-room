import { createRandom, playMove, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import { createCards } from '../src/cards.ts';
import { type Card, type Color, type Face, moja, type State } from '../src/index.ts';
import { type HouseRules, houseRulesFrom, OPTIONS } from '../src/options.ts';

const random = createRandom(() => 0);
let ids = 1000;
const card = (color: Color | null, face: Face): Card => ({ id: ids++, color, face });
const plain = (count: number) => Array.from({ length: count }, () => card('purple', '9'));

/** A table where an orange 5 is on top and nobody's spare cards can be played on it. */
function table(hands: Card[][], changes: Partial<State> = {}): State {
  return {
    hands: hands.map((hand) => [...hand, ...plain(3)]),
    drawPile: plain(20),
    discardPile: [card('orange', '5')],
    color: 'orange',
    turn: 0,
    direction: 1,
    drawn: null,
    stack: 0,
    called: [],
    uncalled: null,
    news: [],
    rules: houseRulesFrom({}),
    ...changes,
  };
}
const move = (state: State, seat: number, input: unknown) =>
  playMove(moja, state, seat, input, random);
const play = (state: State, seat: number, { id }: Card, color?: Color) =>
  move(state, seat, { type: 'play', card: id, color });
const rules = (...ids: (keyof HouseRules)[]) => ({
  rules: houseRulesFrom(Object.fromEntries(ids.map((id) => [id, true]))),
});
const counts = (state: State) => state.hands.map((hand) => hand.length);

test('a deck has the right 108 cards, and larger tables use two', () => {
  const deck = createCards(1);
  expect(deck).toHaveLength(108);
  const count = (color: Color | null, face: Face) =>
    deck.filter((c) => c.color === color && c.face === face).length;
  expect([count('teal', '0'), count('teal', '1'), count('teal', 'skip')]).toEqual([1, 2, 2]);
  expect([count(null, 'wild'), count(null, 'wild draw four')]).toEqual([4, 4]);
  for (const [players, cards] of [
    [2, 108],
    [6, 108],
    [7, 216],
    [10, 216],
  ] as const) {
    const state = moja.setup(players, random, {});
    const all = [...state.hands.flat(), ...state.drawPile, ...state.discardPile];
    expect(counts(state)).toEqual(Array(players).fill(7));
    expect(new Set(all.map(({ id }) => id)).size).toBe(cards);
  }
});

test('the first card is always a number', () => {
  // Turns the deck around, so that wild cards would come first.
  const reversed = { int: () => 0, shuffle: <T>(items: readonly T[]) => items.toReversed() };
  const { discardPile, color } = moja.setup(2, reversed, {});
  expect(discardPile).toMatchObject([{ color, face: '9' }]);
});

test('cards match by colour, number or symbol', () => {
  const byColor = card('orange', '2');
  const byNumber = card('teal', '5');
  const neither = card('teal', '2');
  const start = table([[byColor, byNumber, neither], []]);
  expect(moja.viewFor(start, 0).playable).toEqual([byColor.id, byNumber.id]);
  expect(moja.viewFor(start, 1).playable).toEqual([]);

  const next = play(start, 0, byNumber);
  expect(next).toMatchObject({ color: 'teal', turn: 1 });
  expect(next.discardPile.at(-1)).toEqual(byNumber);
  expect(start.turn).toBe(0);
  expect(() => play(start, 0, neither)).toThrow("That card doesn't match.");
  expect(() => play(start, 0, card('orange', '1'))).toThrow("You don't have that card.");
  expect(() => play(start, 1, byColor)).toThrow("It isn't your turn.");

  const skip = card('pink', 'skip');
  expect(play(table([[skip], []], { discardPile: [card('teal', 'skip')] }), 0, skip).color).toBe(
    'pink',
  );
});

test('nonsense moves are refused', () => {
  for (const input of [
    null,
    undefined,
    4,
    {},
    { type: 'win' },
    { type: 'play' },
    { type: 'play', card: '1' },
    { type: 'play', card: 1, color: 'red' },
    { type: 'play', card: 1, swap: '1' },
    { type: 'catch' },
  ]) {
    expect(() => move(table([[], []]), 0, input)).toThrow("That isn't a valid move.");
  }
});

test('a wild card needs a colour, which the next player has to match', () => {
  const wild = card(null, 'wild');
  const teal = card('teal', '1');
  const orange = card('orange', '1');
  const start = table([[wild], [teal, orange]]);
  expect(() => play(start, 0, wild)).toThrow('Choose a colour');
  const next = play(start, 0, wild, 'teal');
  expect(next).toMatchObject({ color: 'teal', turn: 1 });
  expect(moja.viewFor(next, 1).playable).toEqual([teal.id]);
});

test('action cards skip, turn around and hand out cards', () => {
  const after = (face: Face, players: number, changes?: Partial<State>) => {
    const played = card(face === 'wild draw four' ? null : 'orange', face);
    const hands = Array.from({ length: players }, () => [] as Card[]);
    const turn = changes?.turn ?? 0;
    hands[turn] = [played];
    return play(table(hands, changes), turn, played, 'pink');
  };
  expect(after('skip', 3)).toMatchObject({ turn: 2, news: [{ missed: { seat: 1, took: 0 } }] });
  expect(after('skip', 2).turn).toBe(0);
  expect(after('reverse', 3)).toMatchObject({ turn: 2, direction: -1, news: [{ missed: null }] });
  expect(after('reverse', 3, { direction: -1, turn: 2 })).toMatchObject({ turn: 0, direction: 1 });
  expect(after('reverse', 2)).toMatchObject({ turn: 0, news: [{ missed: { seat: 1 } }] });
  expect(after('skip', 3, { direction: -1 }).turn).toBe(1);

  const two = after('draw two', 3);
  expect([two.turn, counts(two)]).toEqual([2, [3, 5, 3]]);
  const four = after('wild draw four', 3, { direction: -1 });
  expect([four.turn, four.color, counts(four)]).toEqual([1, 'pink', [3, 3, 7]]);
});

test('a drawn card can be played or kept, if it matches', () => {
  const orange = card('orange', '1');
  const drawn = card('orange', '8');
  const start = table([[orange], []], { drawPile: [...plain(5), drawn] });
  const choosing = move(start, 0, { type: 'draw' });
  expect(moja.viewFor(choosing, 0)).toMatchObject({
    hasDrawn: true,
    playable: [drawn.id],
    turn: 0,
  });
  expect(moja.viewFor(choosing, 1)).toMatchObject({ hasDrawn: false, playable: [] });
  expect(() => play(choosing, 0, orange)).toThrow('only play the card you just drew');
  expect(() => move(choosing, 0, { type: 'draw' })).toThrow('already drawn');
  expect(play(choosing, 0, drawn)).toMatchObject({ turn: 1, drawn: null });
  const kept = move(choosing, 0, { type: 'keep' });
  expect(kept).toMatchObject({ turn: 1, drawn: null });
  expect(counts(kept)).toEqual([5, 3]);

  const useless = move(table([[], []]), 0, { type: 'draw' });
  expect([useless.turn, counts(useless)]).toEqual([1, [4, 3]]);
  expect(() => move(start, 0, { type: 'keep' })).toThrow('Play a card or draw one.');
});

test('an empty draw pile is made from the discards, except the top card', () => {
  const top = card('orange', '5');
  const two = card('orange', 'draw two');
  const [last, ...played] = plain(4) as [Card, ...Card[]];
  const start = table([[two], []], { drawPile: [last], discardPile: [...played, top] });
  const next = play(start, 0, two);
  expect(counts(next)).toEqual([3, 5]);
  expect(next.discardPile).toEqual([two]);
  expect(next.drawPile).toHaveLength(3);

  const nothing = move(table([[], []], { drawPile: [] }), 0, { type: 'draw' });
  expect(nothing).toMatchObject({ turn: 1, news: [{ type: 'draw', count: 0 }] });
});

test('the first to run out wins, even on an action card', () => {
  const last = card('orange', 'draw two');
  const start = { ...table([[], [], []]), hands: [[last], plain(1), plain(2)] };
  const end = play(start, 0, last);
  expect(moja.winners(start)).toBeNull();
  expect(moja.winners(end)).toEqual([0]);
  expect(moja.active(end)).toEqual([]);
  expect(counts(end)).toEqual([0, 3, 2]);
  expect(moja.viewFor(end, 2).allHands).toEqual(end.hands);
});

test("nobody is sent another player's cards or the draw pile", () => {
  const state = moja.setup(3, random, {});
  const sent = JSON.stringify(moja.viewFor(state, 1));
  const isSent = ({ id }: Card) => sent.includes(`{"id":${id},`);
  expect(state.hands[1]?.every(isSent)).toBe(true);
  for (const hidden of [state.hands[0], state.hands[2], state.drawPile]) {
    expect(hidden?.some(isSent)).toBe(false);
  }
});

test('calling "Moja!" before or after the second-to-last card is safe', () => {
  const orange = card('orange', '1');
  const start = { ...table([[], [], []]), hands: [[orange, ...plain(1)], plain(4), plain(4)] };
  expect(() => move(start, 1, { type: 'call' })).toThrow('Only call');
  const before = play(move(start, 0, { type: 'call' }), 0, orange);
  expect(before).toMatchObject({ called: [0], uncalled: null });
  expect(() => move(before, 1, { type: 'catch', seat: 0 })).toThrow('Too late');

  const forgot = play(start, 0, orange);
  expect(moja.viewFor(forgot, 1).canCatch).toBe(0);
  expect(moja.viewFor(forgot, 0).canCatch).toBeNull();
  const after = move(forgot, 0, { type: 'call' });
  expect(after).toMatchObject({ called: [0], turn: 1 });
  expect(() => move(after, 0, { type: 'call' })).toThrow('already called');
});

test('someone who forgets to call can be caught until the next player acts', () => {
  const orange = card('orange', '1');
  const start = { ...table([[], [], []]), hands: [[orange, ...plain(1)], plain(4), plain(4)] };
  const forgot = play(start, 0, orange);
  expect(() => move(forgot, 0, { type: 'catch', seat: 0 })).toThrow('Too late');
  expect(() => move(forgot, 2, { type: 'catch', seat: 1 })).toThrow('Too late');
  const caught = move(forgot, 2, { type: 'catch', seat: 0 });
  expect([caught.turn, counts(caught)]).toEqual([1, [3, 4, 4]]);
  expect(() => move(caught, 1, { type: 'catch', seat: 0 })).toThrow('Too late');
  const moved = move(forgot, 1, { type: 'draw' });
  expect(() => move(moved, 2, { type: 'catch', seat: 0 })).toThrow('Too late');
});

test('a call made early is forgotten if the player draws instead', () => {
  const start = { ...table([[], []]), hands: [plain(2), plain(4)] };
  expect(move(move(start, 0, { type: 'call' }), 0, { type: 'draw' }).called).toEqual([]);
});

test('stacked cards add up until someone takes them all', () => {
  const two = card('orange', 'draw two');
  const pinkTwo = card('pink', 'draw two');
  const four = card(null, 'wild draw four');
  const lateTwo = card('teal', 'draw two');
  const skip = card('orange', 'skip');
  const hands = [[two, lateTwo], [pinkTwo, skip], [four]];
  let state = play(table(hands, rules('stacking')), 0, two);
  expect([state.stack, state.turn, counts(state)]).toEqual([2, 1, [4, 5, 4]]);
  // Neither the colour nor other cards help, only draw cards.
  expect(moja.viewFor(state, 1).playable).toEqual([pinkTwo.id]);
  expect(() => play(state, 1, skip)).toThrow('Answer with');
  state = play(state, 1, pinkTwo);
  state = play(state, 2, four, 'teal');
  expect(state).toMatchObject({ stack: 8, turn: 0 });
  expect(moja.viewFor(state, 0).playable).toEqual([]);
  state = move(state, 0, { type: 'draw' });
  expect([state.stack, state.turn, counts(state)]).toEqual([0, 1, [12, 4, 3]]);
});

test('a stack left by the last card is taken by the next player', () => {
  const two = card('orange', 'draw two');
  const start = { ...table([[], []], rules('stacking')), hands: [[two], plain(1)] };
  const end = play({ ...start, stack: 0 }, 0, two);
  expect(moja.winners(end)).toEqual([0]);
  expect([end.stack, counts(end)]).toEqual([0, [0, 3]]);
});

test('jumping in takes over the turn, with exactly the same card', () => {
  const same = card('orange', '5');
  const almost = card('teal', '5');
  const hands = [[], [], [same, almost], []];
  const start = table(hands, rules('jumpIn'));
  expect(moja.viewFor(start, 2).playable).toEqual([same.id]);
  expect(moja.turn?.(start)).toEqual([0]);
  expect(moja.active(start)).toEqual([0, 1, 2, 3]);
  expect(play(start, 2, same)).toMatchObject({ turn: 3, news: [{ seat: 2, jumpedIn: true }] });
  expect(() => play(start, 2, almost)).toThrow('exactly the same card');
  expect(() => play(table(hands), 2, same)).toThrow("It isn't your turn.");

  const wild = card(null, 'wild');
  const afterWild = table([[], [wild]], { ...rules('jumpIn'), discardPile: [card(null, 'wild')] });
  expect(() => play(afterWild, 1, wild, 'teal')).toThrow('exactly the same card');

  const two = card('orange', 'draw two');
  const stacked = table([[], [], [two]], {
    ...rules('jumpIn', 'stacking'),
    discardPile: [card('orange', 'draw two')],
    stack: 2,
  });
  expect(play(stacked, 2, two)).toMatchObject({ turn: 0, stack: 4 });
});

test('a 7 swaps two hands and a 0 passes them all', () => {
  const seven = card('orange', '7');
  const zero = card('orange', '0');
  const [a, b, c] = [plain(2), plain(4), plain(1)];
  const start = table([], rules('sevensAndZeros'));
  const with7 = { ...start, hands: [[seven, ...a], b, c] };
  expect(() => play(with7, 0, seven)).toThrow('Choose someone');
  for (const swap of [0, 3, -1, 0.5]) {
    expect(() => move(with7, 0, { type: 'play', card: seven.id, swap })).toThrow('Choose someone');
  }
  const swapped = move(with7, 0, { type: 'play', card: seven.id, swap: 2 });
  expect(swapped).toMatchObject({ hands: [c, b, a], uncalled: null });

  const with0 = { ...start, hands: [[zero, ...a], b, c] };
  expect(play(with0, 0, zero).hands).toEqual([c, a, b]);
  expect(play({ ...with0, direction: -1 }, 0, zero).hands).toEqual([b, c, a]);

  // Going out wins before anything moves.
  for (const last of [seven, zero]) {
    expect(moja.winners(play({ ...start, hands: [[last], b, c] }, 0, last))).toEqual([0]);
  }
});

test('drawing can go on until a card fits', () => {
  const fits = card('orange', '8');
  const drawPile = [...plain(2), fits, ...plain(3)];
  const state = move(table([[], []], { ...rules('drawUntil'), drawPile }), 0, { type: 'draw' });
  expect(state).toMatchObject({ turn: 0, drawn: fits.id, news: [{ count: 4 }] });
  expect(counts(state)).toEqual([7, 3]);
  const none = move(table([[], []], { ...rules('drawUntil'), drawPile: plain(3) }), 0, {
    type: 'draw',
  });
  expect(none).toMatchObject({ turn: 1, drawn: null, news: [{ count: 3 }] });
});

const ALL_ON = readOptions(OPTIONS);
test.each([
  [2, {}],
  [7, {}],
  [2, ALL_ON],
  [3, ALL_ON],
  [6, ALL_ON],
  [10, ALL_ON],
])('games of %i players can be played to the end', (players, options) => {
  let seed = players;
  const dice = createRandom((max) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  });
  for (let game = 0; game < 20; game++) {
    let state = moja.setup(players, dice, options);
    const total = [...state.hands.flat(), ...state.drawPile, ...state.discardPile].length;
    let moves = 0;
    while (!moja.winners(state)) {
      expect(++moves).toBeLessThan(5000);
      const [seat] = (moja.turn?.(state) ?? []) as [number];
      const { playable, hasDrawn } = moja.viewFor(state, seat);
      const input =
        playable.length > 0
          ? {
              type: 'play',
              card: playable[dice.int(playable.length)],
              color: 'teal',
              swap: (seat + 1) % players,
            }
          : { type: hasDrawn ? 'keep' : 'draw' };
      state = playMove(moja, state, seat, input, dice);
      const all = [...state.hands.flat(), ...state.drawPile, ...state.discardPile];
      expect(new Set(all.map(({ id }) => id)).size).toBe(total);
    }
  }
});

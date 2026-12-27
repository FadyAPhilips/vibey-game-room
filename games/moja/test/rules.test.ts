import { createRandom, playMove } from '@vibey/engine';
import { expect, test } from 'vitest';
import { createCards } from '../src/cards.ts';
import { type Card, type Color, type Face, moja, type State } from '../src/index.ts';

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
    news: null,
    ...changes,
  };
}
const move = (state: State, seat: number, input: unknown) =>
  playMove(moja, state, seat, input, random);
const play = (state: State, seat: number, { id }: Card, color?: Color) =>
  move(state, seat, { type: 'play', card: id, color });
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
  expect(after('skip', 3)).toMatchObject({ turn: 2, news: { missed: { seat: 1, took: 0 } } });
  expect(after('skip', 2).turn).toBe(0);
  expect(after('reverse', 3)).toMatchObject({ turn: 2, direction: -1, news: { missed: null } });
  expect(after('reverse', 3, { direction: -1, turn: 2 })).toMatchObject({ turn: 0, direction: 1 });
  expect(after('reverse', 2)).toMatchObject({ turn: 0, news: { missed: { seat: 1 } } });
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
  expect(nothing).toMatchObject({ turn: 1, news: { type: 'draw', count: 0 } });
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

test.each([2, 3, 6, 7, 10])('games of %i players can be played to the end', (players) => {
  let seed = players;
  const dice = createRandom((max) => {
    seed = (seed * 48271) % 2147483647;
    return seed % max;
  });
  for (let game = 0; game < 20; game++) {
    let state = moja.setup(players, dice, {});
    const total = [...state.hands.flat(), ...state.drawPile, ...state.discardPile].length;
    let moves = 0;
    while (!moja.winners(state)) {
      expect(++moves).toBeLessThan(5000);
      const [seat] = moja.active(state) as [number];
      const { playable, hasDrawn } = moja.viewFor(state, seat);
      const input =
        playable.length > 0
          ? { type: 'play', card: playable[dice.int(playable.length)], color: 'teal' }
          : { type: hasDrawn ? 'keep' : 'draw' };
      state = playMove(moja, state, seat, input, dice);
      const all = [...state.hands.flat(), ...state.drawPile, ...state.discardPile];
      expect(new Set(all.map(({ id }) => id)).size).toBe(total);
    }
  }
});

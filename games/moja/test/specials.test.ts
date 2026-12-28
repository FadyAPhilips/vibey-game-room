import { type Options, readOptions } from '@vibey/engine';
import { expect, test } from 'vitest';
import { type Card, moja, type State } from '../src/index.ts';
import { OPTIONS } from '../src/options.ts';
import { SPECIALS, type Special } from '../src/specials.ts';
import { card, counts, move, plain, play, random, rules, table } from './table.ts';

/** Seat 0 of 3 holds the special card and, like the others, three spare blue cards. */
function special(face: Special, changes: Partial<State> = {}) {
  const played = card(null, face);
  return { played, start: table([[played], [], []], { specials: [face], ...changes }) };
}

test('special cards are only in the deck when chosen, two of each', () => {
  const setUp = (options: Options) => {
    const state = moja.setup(2, random, readOptions(OPTIONS, options));
    return [...state.hands.flat(), ...state.drawPile, ...state.discardPile];
  };
  expect(setUp({})).toHaveLength(108);
  const cards = setUp({ mirror: true, bleach: true });
  expect(cards).toHaveLength(112);
  expect(cards.filter(({ face }) => face === 'mirror')).toHaveLength(2);
});

test('used special cards leave the game when the discards are shuffled again', () => {
  const discardPile = [
    card(null, '+8'),
    card(null, 'wild'),
    card('green', '3'),
    card('yellow', '5'),
  ];
  const state = move(table([[], []], { drawPile: [], discardPile }), 0, { type: 'draw' });
  const left = [...state.hands.flat(), ...state.drawPile, ...state.discardPile];
  expect(left.some(({ face }) => face === '+8')).toBe(false);
  expect(left).toHaveLength(3 + 3 + 3);
});

test('half hand and bleach get rid of your own cards', () => {
  const half = special('half hand');
  const afterHalf = play(half.start, 0, half.played, 'green');
  expect(afterHalf).toMatchObject({ turn: 1, color: 'green', news: [{ dropped: 1 }] });
  expect(counts(afterHalf)).toEqual([2, 3, 3]);
  expect(afterHalf.discardPile.at(-1)).toEqual(half.played);

  const { played, start } = special('bleach');
  const green = card('green', '1');
  const mixed = { ...start, hands: start.hands.with(0, [played, green, ...plain(3)]) };
  expect(counts(play(mixed, 0, played, 'green'))).toEqual([3, 3, 3]);
  // Down to one, but not by playing the second-to-last card, so there is nothing to call.
  const bleached = play(mixed, 0, played, 'blue');
  expect(bleached).toMatchObject({ uncalled: null, news: [{ dropped: 3 }] });
  expect(moja.winners(bleached)).toBeNull();
  expect(moja.winners(play(start, 0, played, 'blue'))).toEqual([0]);
});

test('+8 and reverse +4 hit the next player, and stack by height', () => {
  const eight = special('+8');
  const hit = play(eight.start, 0, eight.played, 'green');
  expect([hit.turn, counts(hit)]).toEqual([2, [3, 11, 3]]);

  const reverse = special('reverse +4');
  const behind = play(reverse.start, 0, reverse.played, 'green');
  expect([behind.turn, behind.direction, counts(behind)]).toEqual([1, -1, [3, 3, 7]]);

  const [four, higher] = [card(null, 'reverse +4'), card(null, '+8')];
  const two = card('yellow', 'draw two');
  const stacked = play(table([[two], [four], []], rules('stacking')), 0, two);
  // Turning around sends the stack back to where it came from.
  expect(play(stacked, 1, four, 'green')).toMatchObject({
    turn: 0,
    waiting: { count: 6, level: 4 },
  });
  const high = play(table([[higher], [four]], rules('stacking')), 0, higher, 'green');
  expect(moja.viewFor(high, 1).playable).toEqual([]);
});

test('super +4 and deny Moja hit everyone else, and nobody misses a turn', () => {
  const four = special('super +4');
  const after = play(four.start, 0, four.played, 'green');
  expect([after.turn, counts(after)]).toEqual([1, [3, 7, 7]]);

  const { played, start } = special('deny moja');
  const hands = [[played, ...plain(1)], plain(1), plain(2)];
  const denied = play({ ...start, hands }, 0, played, 'green');
  expect(counts(denied)).toEqual([1, 7, 2]);
  expect(denied).toMatchObject({
    turn: 1,
    uncalled: 0,
    news: [{ drew: [{ seat: 1, count: 6 }] }],
  });
});

test('a super skip chooses who goes next', () => {
  const { played, start } = special('super skip');
  const go = (target?: number) =>
    move(start, 0, { type: 'play', card: played.id, color: 'green', target });
  expect(go(2)).toMatchObject({ turn: 2, news: [{ sentTo: 2 }] });
  for (const target of [undefined, 0, 3]) {
    expect(() => go(target)).toThrow('Choose another player');
  }
});

test('a super reverse sends back what is waiting, even without stacking', () => {
  const two = card('yellow', 'draw two');
  const [back, again] = [card(null, 'super reverse'), card(null, 'super reverse')];
  const start = table([[two, again], [back], []], { specials: ['super reverse'] });
  const waits = play(start, 0, two);
  expect(waits).toMatchObject({ turn: 1, waiting: { count: 2 } });
  expect(moja.viewFor(waits, 1).playable).toEqual([back.id]);
  const returned = play(waits, 1, back, 'green');
  expect(returned).toMatchObject({ turn: 0, direction: -1, waiting: { count: 2 } });
  expect(play(returned, 0, again, 'green')).toMatchObject({ turn: 1, waiting: { count: 2 } });
  const taken = move(returned, 0, { type: 'draw' });
  expect([taken.turn, taken.waiting, counts(taken)]).toEqual([2, null, [6, 3, 3]]);

  // With nothing waiting it is a reverse.
  const alone = play(table([[back], [], []]), 0, back, 'green');
  expect(alone).toMatchObject({ turn: 2, direction: -1 });
  expect(play(table([[back], []]), 0, back, 'green').turn).toBe(0);
});

test('a colour roulette goes on until the colour turns up', () => {
  const drawPile = [...plain(3), card('green', '1'), card(null, 'wild'), ...plain(2)];
  const back = card(null, 'super reverse');
  const { played, start } = special('colour roulette', { drawPile });
  const spinning = play(start, 0, played, 'green');
  expect(spinning).toMatchObject({ turn: 1, waiting: { type: 'roulette', color: 'green' } });
  const done = move(spinning, 1, { type: 'draw' });
  expect([done.turn, done.waiting, counts(done)]).toEqual([2, null, [3, 7, 3]]);

  const armed = { ...spinning, hands: spinning.hands.with(1, [back, ...plain(2)]) };
  expect(play(armed, 1, back, 'red')).toMatchObject({
    turn: 0,
    color: 'red',
    waiting: { type: 'roulette', color: 'green' },
  });

  const pile = [card('green', '1'), ...plain(1), card('green', '2')];
  const everyone = special('super colour roulette', { drawPile: pile });
  const after = play(everyone.start, 0, everyone.played, 'green');
  expect([after.turn, counts(after)]).toEqual([1, [3, 4, 5]]);
});

test('communism deals all the cards out evenly', () => {
  const { played, start } = special('communism');
  const hands = [[played, ...plain(2)], plain(9), plain(3)];
  const after = play({ ...start, hands }, 0, played, 'green');
  expect(after).toMatchObject({ turn: 1, news: [{ dealt: true }] });
  // 14 cards for 3 players, and whoever played it gets the smaller share.
  expect(counts(after)).toEqual([4, 5, 5]);
});

test('a mirror becomes a copy of the last card', () => {
  const mirror = card(null, 'mirror');
  const copyOf = (top: Card, changes: Partial<State> = {}) =>
    table([[mirror], [], []], { discardPile: [top], ...changes });

  const number = play(copyOf(card('yellow', '5')), 0, mirror);
  expect(number).toMatchObject({ color: 'yellow', turn: 1, acting: { face: '5' } });
  const five = card('green', '5');
  const next = { ...number, hands: number.hands.with(1, [five, ...plain(1)]) };
  expect(moja.viewFor(next, 1).playable).toEqual([five.id]);

  expect(play(copyOf(card('yellow', 'skip')), 0, mirror).turn).toBe(2);
  expect(counts(play(copyOf(card(null, '+8')), 0, mirror, 'red'))).toEqual([3, 11, 3]);
  expect(() => play(copyOf(card(null, 'wild')), 0, mirror)).toThrow('Choose a colour');
  const seven = copyOf(card('yellow', '7'), rules('sevensAndZeros'));
  expect(() => play(seven, 0, mirror)).toThrow('Choose another player');

  const waits = copyOf(card('yellow', 'draw two'), {
    ...rules('stacking'),
    waiting: { type: 'stack', count: 2, level: 2 },
  });
  expect(play(waits, 0, mirror)).toMatchObject({ turn: 1, waiting: { count: 4 } });
  expect(moja.viewFor({ ...waits, ...rules() }, 0).playable).toEqual([]);
});

test.each(SPECIALS)('going out on $name wins at once', ({ face }) => {
  const last = card(null, face);
  const start = { ...table([[], [], []]), hands: [[last], plain(1), plain(2)] };
  expect(moja.winners(play(start, 0, last, 'blue'))).toEqual([0]);
});

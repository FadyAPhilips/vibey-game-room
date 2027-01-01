import { expect, test } from 'vitest';
import { totalOf } from '../src/cards.ts';
import { dibs, type State } from '../src/index.ts';
import { suggestPayment } from '../src/payment.ts';
import { card, cards, names, noWay, onTable, pay, pile, play, random, table } from './table.ts';

const timed = { turnSeconds: 30 };
const timeUp = (state: State) => dibs.timeUp?.(state, random) as State;
const ids = (state: State) => dibs.countdowns?.(state).map(({ id }) => id);

test('there is a timer only when the host wants one', () => {
  expect(ids(table([{}, {}]))).toEqual([]);
  expect(dibs.countdowns?.(table([{}, {}], timed))).toMatchObject([{ seconds: 30 }]);
});

test('the turn waits while others answer, and a No way gives new time', () => {
  const sides = [
    { hand: ['Party'] },
    { hand: ['No way'], bank: ['5 money'] },
    { bank: ['2 money'] },
  ];
  const start = table(sides, timed);
  const asked = play(start, 'Party');
  const [turn, answer] = ids(asked) as [string, string];
  expect([turn]).toEqual(ids(start));
  expect(dibs.countdowns?.(asked).at(-1)?.seconds).toBe(20);
  // Someone else answering changes nothing.
  expect(ids(pay(asked, 2, '2 money'))).toEqual([turn, answer]);
  expect(ids(noWay(asked, 1))?.[1]).not.toBe(answer);
  // Out of time, everyone pays, and a No way stands.
  const after = timeUp(noWay(asked, 1));
  expect(after.banks.map(names)).toEqual([['2 money'], ['5 money'], []]);
  expect(ids(after)).toEqual([turn]);
});

test('a turn that runs out ends, and the cheapest cards go', () => {
  const hand = ['10 money', '5 money', '4 money', '3 money', 'Any colour wild', 'Swipe', 'Bus'];
  const state = timeUp(table([{ hand: ['1 money', ...hand, '1 money'] }, {}], timed));
  expect(names(state.hands[0])).toEqual(hand);
  expect(names(state.drawPile.slice(0, 2))).toEqual(['1 money', '1 money']);
  expect(state.turn).toBe(1);
});

test('someone who does not answer gives what was asked for', () => {
  const sides = [{ hand: ['Swipe'] }, { piles: [pile('green', ['Mini golf'])] }];
  const state = timeUp(play(table(sides, timed), 'Swipe', { take: card('Mini golf') }));
  expect(onTable(state, 0)).toEqual({ green: ['Mini golf'] });
  expect(state.pending).toBeNull();
});

test('a suggested payment wastes as little as it can, and keeps complete sets', () => {
  const suggest = (bank: string[], piles: ReturnType<typeof pile>[], amount: number) =>
    names(suggestPayment(cards(...bank), piles, amount)).sort();
  expect(suggest(['1 money', '2 money', '3 money', '5 money'], [], 8)).toEqual([
    '3 money',
    '5 money',
  ]);
  expect(suggest(['10 money', '4 money', '3 money'], [], 5)).toEqual(['3 money', '4 money']);
  expect(suggest(['1 money', '1 money', '2 money'], [], 2)).toEqual(['2 money']);
  // Money goes before places, even if that is more than needed.
  expect(suggest(['5 money'], [pile('black', ['Bus'])], 2)).toEqual(['5 money']);
  const sets = [pile('blue', ['Rooftop pool', 'Penthouse']), pile('black', ['Bus', 'Tram'])];
  expect(suggest(['1 money'], sets, 3)).toEqual(['1 money', 'Bus']);
  expect(suggest(['1 money'], sets, 9)).toEqual(['1 money', 'Bus', 'Rooftop pool', 'Tram']);
  const all = suggestPayment(cards('1 money'), sets, 99);
  expect(totalOf(all)).toBe(13);
});

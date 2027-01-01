import { playerLimits, readOptions, SPECTATOR } from '@vibey/engine';
import { expect, test } from 'vitest';
import { ACTIONS, DECK, type District } from '../src/cards.ts';
import { dibs, type State } from '../src/index.ts';
import {
  accept,
  allCards,
  card,
  cards,
  move,
  names,
  noWay,
  onTable,
  pay,
  pile,
  play,
  random,
  seeded,
  table,
} from './table.ts';

const skyline = () => pile('blue', ['Rooftop pool', 'Penthouse']);
const coffee = () => pile('brown', ['Coffee cart', 'Donut shop']);
const essentials = () => pile('mint', ['Wi-Fi', 'Laundry']);
const end = (state: State, ...discards: number[]) =>
  move(state, state.turn, { type: 'end', discards });
const put = (state: State, name: string, district: District) =>
  move(state, state.turn, { type: 'place', card: card(name), district });
const bank = (state: State, name: string) =>
  move(state, state.turn, { type: 'bank', card: card(name) });

test('the deck is that of the spec', () => {
  const count = (type: string) => DECK.filter((one) => one.type === type).length;
  expect(DECK).toHaveLength(106);
  expect(count('money')).toBe(20);
  expect(count('place')).toBe(28);
  expect(count('wild') + count('joker')).toBe(11);
  expect(count('rent')).toBe(13);
  expect(count('action')).toBe(34);
  const money = DECK.reduce((sum, one) => sum + (one.type === 'money' ? one.value : 0), 0);
  expect(money).toBe(57);
});

test('everyone is dealt 5 cards, and someone at random draws 2 more', () => {
  const first = new Set<number>();
  for (let seed = 0; seed < 30; seed++) {
    const state = dibs.setup(3, seeded(seed), readOptions(dibs.options));
    expect(state.hands.map((hand) => hand.length).sort()).toEqual([5, 5, 7]);
    expect(state.hands[state.turn]).toHaveLength(7);
    expect(dibs.active(state)).toEqual([state.turn]);
    first.add(state.turn);
  }
  expect(first.size).toBe(3);
});

test('there are two decks with more than 5 players, and in a double game', () => {
  const size = (players: number, chosen = {}) => {
    const state = dibs.setup(players, random, readOptions(dibs.options, chosen));
    return [allCards(state).length, state.goal];
  };
  expect(size(5)).toEqual([106, 3]);
  expect(size(6)).toEqual([212, 3]);
  expect(size(10)).toEqual([212, 3]);
  expect(size(2, { doubleGame: true })).toEqual([212, 6]);
  expect(playerLimits(dibs, { doubleGame: false })).toEqual({ min: 2, max: 10 });
  expect(playerLimits(dibs, { doubleGame: true })).toEqual({ min: 2, max: 5 });
});

test('a turn has up to 3 plays, and the next player draws 2, or 5 with an empty hand', () => {
  let state = table([{ hand: ['1 money', '2 money', 'Swipe', 'Cinema'] }, { hand: ['Bus'] }, {}]);
  state = bank(bank(state, '1 money'), 'Swipe');
  state = put(state, 'Cinema', 'red');
  expect(names(state.banks[0])).toEqual(['1 money', 'Swipe']);
  expect(onTable(state, 0)).toEqual({ red: ['Cinema'] });
  expect(() => bank(state, '2 money')).toThrow('You can play 3 cards');
  expect(() => move(state, 1, { type: 'end', discards: [] })).toThrow("It isn't your turn.");
  state = end(state);
  expect(state).toMatchObject({ turn: 1, playsLeft: 3 });
  expect(state.hands[1]).toHaveLength(3);
  state = end(state);
  expect(state.hands[2]).toHaveLength(5);
});

test('places never go in the bank, nor on another colour', () => {
  const state = table([{ hand: ['Cinema', 'Any colour wild', '5 money'] }, {}]);
  expect(() => bank(state, 'Cinema')).toThrow("Places can't go in the bank.");
  expect(() => bank(state, 'Any colour wild')).toThrow("Places can't go in the bank.");
  expect(() => put(state, 'Cinema', 'green')).toThrow("can't go there");
  expect(() => put(state, '5 money', 'green')).toThrow("can't go there");
  expect(() => bank(state, 'Bus')).toThrow("You don't have that card.");
});

test('cards over the limit of 7 go under the draw pile', () => {
  const hand = [
    '1 money',
    '1 money',
    '2 money',
    '2 money',
    '3 money',
    '3 money',
    'Bus',
    'Tram',
    'Ferry',
  ];
  const state = table([{ hand }, {}]);
  expect(() => end(state)).toThrow('Choose 2 cards to put under the draw pile.');
  expect(() => end(state, card('Bus'), card('Bus'))).toThrow('Choose 2 cards');
  expect(() => end(state, card('Bus'), card('Cinema'))).toThrow('Choose 2 cards');
  const after = end(state, card('Bus'), card('Ferry'));
  expect(after.hands[0]).toHaveLength(7);
  expect(names(after.drawPile.slice(0, 2))).toEqual(['Bus', 'Ferry']);
  // Which ones they were stays secret.
  expect(after.news).toContainEqual(expect.objectContaining({ type: 'discard', count: 2 }));
  expect(JSON.stringify(after.news)).not.toContain(`[${card('Bus')}`);
  const small = table([{ hand: ['Bus'] }, {}]);
  expect(() => end(small, card('Bus'))).toThrow('You can keep up to 7 cards.');
});

test('the play pile is shuffled when there is nothing left to draw', () => {
  const state = {
    ...table([{ hand: ['Fresh cards'] }, {}]),
    drawPile: cards('Bus'),
    playPile: cards('Cinema'),
  };
  const after = play(state, 'Fresh cards');
  expect(after.hands[0]).toHaveLength(2);
  expect(names(after.hands[0])).toContain('Bus');
  expect(after.playsLeft).toBe(2);
  // With no cards anywhere, the turn goes on without any.
  const empty = end({ ...table([{}, {}]), drawPile: [], playPile: [] });
  expect(empty).toMatchObject({ turn: 1, hands: [[], []] });
});

test('3 complete sets of different colours win at once in your own turn', () => {
  const state = table([
    { hand: ['Laundry'], piles: [skyline(), coffee(), pile('mint', ['Wi-Fi'])] },
    {},
  ]);
  expect(dibs.winners(state)).toBeNull();
  const won = put(state, 'Laundry', 'mint');
  expect(dibs.winners(won)).toEqual([0]);
  expect(dibs.active(won)).toEqual([]);
  expect(won.news.slice(-2)).toMatchObject([{ type: 'complete' }, { type: 'win', seat: 0 }]);
});

test('two sets of one colour count as one, and a double game takes 6 sets', () => {
  const twice = table([{ hand: ['1 money'], piles: [skyline(), coffee(), coffee()] }, {}]);
  expect(dibs.winners(bank(twice, '1 money'))).toBeNull();
  const double = table([{ hand: ['1 money'], piles: [skyline(), coffee(), essentials()] }, {}], {
    doubleGame: true,
  });
  expect(dibs.winners(bank(double, '1 money'))).toBeNull();
});

test('a third set completed in the turn of someone else wins when the own turn starts', () => {
  const sides = [
    { hand: ['Swap'], piles: [pile('mint', ['Laundry']), pile('red', ['Cinema'])] },
    { piles: [skyline(), coffee(), pile('mint', ['Wi-Fi']), pile('black', ['Bus'])] },
  ];
  const swap = { take: card('Bus'), give: card('Laundry') };
  const state = accept(play(table(sides), 'Swap', swap), 1);
  expect(onTable(state, 1)).toHaveProperty('mint', ['Wi-Fi', 'Laundry']);
  expect(dibs.winners(state)).toBeNull();
  const next = end(state);
  expect(dibs.winners(next)).toEqual([1]);
  expect(next.hands[1]).toEqual([]);
});

test('rent charges everyone for the best set of that colour', () => {
  const sides = [
    {
      hand: ['Night out or Food street rent'],
      piles: [pile('orange', ['Taco truck', 'Noodle bar'])],
    },
    { bank: ['5 money'] },
    { bank: ['1 money', '2 money'] },
    {},
  ];
  const start = table(sides);
  const rent = 'Night out or Food street rent';
  expect(() => play(start, rent)).toThrow('Choose a colour that is on the card.');
  expect(() => play(start, rent, { district: 'red' })).toThrow('Choose a colour');
  expect(() => play(start, rent, { district: 'pink' })).toThrow('nothing to collect rent for');
  let state = play(start, rent, { district: 'orange' });
  // Whoever has nothing is skipped.
  expect(dibs.active(state)).toEqual([1, 2]);
  expect(dibs.turn?.(state)).toEqual([0]);
  expect(() => end(state)).toThrow("It isn't your turn.");
  expect(() => accept(state, 1)).toThrow('Choose what to pay with.');
  expect(() => pay(state, 2, '1 money')).toThrow('You have to pay 3.');
  expect(() => pay(state, 2, '5 money')).toThrow("You can't pay with that.");
  // There is no change.
  state = pay(pay(state, 2, '1 money', '2 money'), 1, '5 money');
  expect(names(state.banks[0])).toEqual(['1 money', '2 money', '5 money']);
  expect(state).toMatchObject({ pending: null, playsLeft: 2 });
  expect(state.tally).toMatchObject([{ collected: 8 }, { paid: 5 }, { paid: 3 }, { paid: 0 }]);
});

test('double rent takes a play of its own, and two of them make it four times as much', () => {
  const hand = ['Park or Skyline rent', 'Double rent', 'Double rent', '1 money', 'Swipe'];
  const sides = [{ hand, piles: [skyline()] }, { bank: ['10 money'] }];
  const rent = (doubles: number[], state = table(sides)) =>
    play(state, 'Park or Skyline rent', { district: 'blue', doubles });
  expect(rent([card('Double rent')])).toMatchObject({
    playsLeft: 1,
    pending: { effect: { amount: 16 } },
  });
  expect(rent([card('Double rent'), card('Double rent', 1)])).toMatchObject({
    playsLeft: 0,
    pending: { effect: { amount: 32 } },
  });
  const later = bank(bank(table(sides), '1 money'), 'Swipe');
  expect(() => rent([card('Double rent')], later)).toThrow('You have only one play left.');
  expect(() => rent([card('Double rent'), card('Double rent')])).toThrow(
    "You don't have that card.",
  );
  expect(() => rent([card('Swipe')])).toThrow("You don't have that card.");
  expect(() => play(table(sides), 'Double rent')).toThrow('Play it together with a rent card.');
});

test('rent of any colour and Pay up charge one player, and Party everyone', () => {
  const sides = [
    { hand: ['Any colour rent', 'Pay up', 'Party'], piles: [skyline()] },
    { bank: ['10 money'] },
    { bank: ['5 money'] },
  ];
  const state = table(sides);
  expect(() => play(state, 'Any colour rent', { district: 'blue' })).toThrow('another player');
  expect(() => play(state, 'Any colour rent', { district: 'blue', target: 0 })).toThrow('another');
  expect(play(state, 'Any colour rent', { district: 'blue', target: 2 }).pending).toMatchObject({
    effect: { amount: 8 },
    open: [{ seat: 2 }],
  });
  expect(play(state, 'Pay up', { target: 1 }).pending).toMatchObject({
    effect: { amount: 5 },
    open: [{ seat: 1 }],
  });
  expect(play(state, 'Party').pending).toMatchObject({
    effect: { amount: 2 },
    open: [{ seat: 1 }, { seat: 2 }],
  });
  expect(() => play(state, 'Pay up', { target: 7 })).toThrow('Choose another player.');
});

test('someone who cannot pay it all gives everything, except a wild of any colour', () => {
  const sides = [
    { hand: ['Pay up'] },
    { bank: ['1 money'], piles: [pile('sky', ['Surf shop', 'Any colour wild'])] },
  ];
  const state = play(table(sides), 'Pay up', { target: 1 });
  expect(() => pay(state, 1, '1 money')).toThrow('You have to pay 5.');
  expect(() => pay(state, 1, '1 money', 'Any colour wild')).toThrow("You can't pay with that.");
  const paid = pay(state, 1, '1 money', 'Surf shop');
  expect(onTable(paid, 0)).toEqual({ sky: ['Surf shop'] });
  expect(onTable(paid, 1)).toEqual({ sky: ['Any colour wild'] });
  expect(paid.hands[1]).toEqual([]);
});

test('a wild that was paid goes where it helps most', () => {
  const sides = [
    {
      hand: ['Pay up'],
      piles: [pile('sky', ['Surf shop']), pile('black', ['Bus', 'Tram', 'Ferry'])],
    },
    { piles: [pile('sky', ['Beach or Transit wild'])] },
  ];
  const paid = pay(play(table(sides), 'Pay up', { target: 1 }), 1, 'Beach or Transit wild');
  expect(onTable(paid, 0)).toEqual({
    sky: ['Surf shop'],
    black: ['Bus', 'Tram', 'Ferry', 'Beach or Transit wild'],
  });
});

test('Swipe and Swap leave complete sets alone', () => {
  const sides = [
    { hand: ['Swipe', 'Swap'], piles: [pile('red', ['Cinema']), coffee()] },
    { piles: [skyline(), pile('green', ['Mini golf', 'Tree house'])] },
  ];
  const state = table(sides);
  expect(() => play(state, 'Swipe', { take: card('Penthouse') })).toThrow(
    'Complete sets are safe.',
  );
  expect(() => play(state, 'Swipe', { take: card('Cinema') })).toThrow('from another player');
  expect(() => play(state, 'Swipe')).toThrow('from another player');
  const swipe = play(state, 'Swipe', { take: card('Mini golf') });
  // Nothing moves before they answer.
  expect(onTable(swipe, 1)).toHaveProperty('green', ['Mini golf', 'Tree house']);
  const swiped = accept(swipe, 1);
  expect(onTable(swiped, 0)).toMatchObject({ green: ['Mini golf'] });
  expect(onTable(swiped, 1)).toMatchObject({ green: ['Tree house'] });
  expect(swiped.tally[0]).toMatchObject({ taken: 1 });

  const give = (name: string) => ({ take: card('Mini golf'), give: card(name) });
  expect(() => play(state, 'Swap', give('Donut shop'))).toThrow('Complete sets are safe.');
  expect(() => play(state, 'Swap', give('Bus'))).toThrow('Choose a place on the table.');
  const swapped = accept(play(state, 'Swap', give('Cinema')), 1);
  expect(onTable(swapped, 0)).toEqual({ brown: expect.any(Array), green: ['Mini golf'] });
  expect(onTable(swapped, 1)).toMatchObject({ green: ['Tree house'], red: ['Cinema'] });
});

test('Takeover takes a complete set with everything on it', () => {
  const built = pile('blue', ['Rooftop pool', 'Penthouse'], {
    terrace: card('Terrace'),
    tower: card('Tower'),
  });
  const loose = pile('green', ['Mini golf']);
  const state = table([{ hand: ['Takeover'] }, { piles: [built, loose] }]);
  expect(() => play(state, 'Takeover', { pile: loose.id })).toThrow("isn't complete");
  const taken = accept(play(state, 'Takeover', { pile: built.id }), 1);
  expect(taken.piles).toEqual([[built], [loose]]);
  expect(taken.tally[0]).toMatchObject({ taken: 2 });
});

test('No way cancels it, and can be answered with another one', () => {
  const sides = [{ hand: ['Swipe', 'No way'] }, { piles: [pile('green', ['Mini golf'])] }];
  const start = table(sides);
  // Their No way is another card than seat 0 has.
  start.hands[1] = [card('No way', 1), card('No way', 2)];
  const asked = play(start, 'Swipe', { take: card('Mini golf') });
  const cancelled = noWay(asked, 1);
  expect(dibs.active(cancelled)).toEqual([0]);
  // Whoever played it must say so, even if nothing can be done about it.
  const gaveUp = accept(cancelled, 0, 1);
  expect(gaveUp).toMatchObject({ pending: null, playsLeft: 2 });
  expect(onTable(gaveUp, 1)).toEqual({ green: ['Mini golf'] });

  const again = noWay(cancelled, 0, 1);
  expect(dibs.active(again)).toEqual([1]);
  expect(again.playsLeft).toBe(2);
  expect(onTable(accept(again, 1), 0)).toEqual({ green: ['Mini golf'] });
  const last = noWay(again, 1);
  expect(() => noWay(last, 0, 1)).toThrow("You don't have a No way card.");
  expect(onTable(accept(last, 0, 1), 1)).toEqual({ green: ['Mini golf'] });
  expect(last.tally).toMatchObject([{ noWays: 1 }, { noWays: 2 }]);
  expect(() => play(table(sides), 'No way')).toThrow('Keep it for when');
});

test('a No way protects only whoever plays it', () => {
  const sides = [
    { hand: ['Party'] },
    { hand: ['No way'], bank: ['5 money'] },
    { bank: ['2 money'] },
  ];
  let state = noWay(play(table(sides), 'Party'), 1);
  expect(dibs.active(state).sort()).toEqual([0, 2]);
  // They say whose No way they answer.
  expect(() => accept(state, 0)).toThrow('Nothing to answer there.');
  expect(() => accept(state, 0, 2)).toThrow('Nothing to answer there.');
  state = pay(accept(state, 0, 1), 2, '2 money');
  expect(state.pending).toBeNull();
  expect(state.banks.map(names)).toEqual([['2 money'], ['5 money'], []]);
});

test('a terrace goes on a complete set, and a tower on top of it', () => {
  const sides = [
    { hand: ['Terrace', 'Tower', 'Park or Skyline rent'], piles: [skyline(), essentials()] },
    { bank: ['10 money'] },
  ];
  const state = table(sides);
  const [blue, mint] = (state.piles[0] ?? []).map(({ id }) => id) as [number, number];
  expect(() => play(state, 'Terrace', { pile: mint })).toThrow("You can't put a terrace there.");
  expect(() => play(state, 'Tower', { pile: blue })).toThrow("You can't put a tower there.");
  const built = play(play(state, 'Terrace', { pile: blue }), 'Tower', { pile: blue });
  const rent = play(built, 'Park or Skyline rent', { district: 'blue' });
  expect(rent.pending).toMatchObject({ effect: { amount: 15 } });
});

test('what was built on a set that is broken up goes to the bank', () => {
  const built = { terrace: card('Terrace'), tower: card('Tower') };
  const sides = [
    { hand: ['Pay up'] },
    { piles: [pile('blue', ['Rooftop pool', 'Penthouse'], built)] },
  ];
  const state = play(table(sides), 'Pay up', { target: 1 });
  const broken = pay(state, 1, 'Rooftop pool', 'Tower');
  expect(onTable(broken, 1)).toEqual({ blue: ['Penthouse'] });
  expect(names(broken.banks[1])).toEqual(['Terrace']);
  expect(names(broken.banks[0])).toEqual(['Tower']);
  // A tower can't stay without its terrace.
  const without = pay(state, 1, 'Terrace', 'Penthouse');
  expect(names(without.banks[1])).toEqual(['Tower']);
});

test('a spare card fills the gap in a set that is broken up', () => {
  const sides = [
    { hand: ['Pay up'] },
    {
      piles: [
        pile('red', ['Cinema', 'Comedy club', 'Concert hall'], { terrace: card('Terrace') }),
        pile('red', ['Show time or Market wild']),
      ],
    },
  ];
  const paid = pay(play(table(sides), 'Pay up', { target: 1 }), 1, 'Cinema', 'Comedy club');
  expect(onTable(paid, 1)).toEqual({ red: ['Concert hall', 'Show time or Market wild'] });
  expect(names(paid.banks[1])).toEqual(['Terrace']);
  const two = pay(play(table([{ hand: ['Party'] }, sides[1] as object]), 'Party'), 1, 'Cinema');
  expect(two.piles[1]).toMatchObject([{ terrace: card('Terrace'), cards: { length: 3 } }]);
});

test('wilds move freely in your own turn, except from a set with a terrace', () => {
  const wild = 'Show time or Market wild';
  const red = ['Cinema', 'Comedy club', wild];
  const moveTo = (state: State, name: string, district: District) =>
    move(state, 0, { type: 'move', card: card(name), district });
  const state = table([{ piles: [pile('red', red), pile('yellow', ['Toy store'])] }, {}]);
  const moved = moveTo({ ...state, playsLeft: 0 }, wild, 'yellow');
  expect(onTable(moved, 0)).toEqual({ red: red.slice(0, 2), yellow: ['Toy store', wild] });
  expect(moveTo(moved, wild, 'red').news.filter(({ type }) => type === 'move')).toHaveLength(1);
  expect(() => moveTo(state, wild, 'green')).toThrow("You can't move it there.");
  expect(() => moveTo(state, 'Cinema', 'yellow')).toThrow("You can't move it there.");
  const built = table([{ piles: [pile('red', red, { terrace: card('Terrace') })] }, {}]);
  expect(() => moveTo(built, wild, 'yellow')).toThrow("can't be broken up");
});

test('wilds of any colour are no set and earn no rent by themselves', () => {
  const jokers = ['Any colour wild', 'Any colour wild'];
  const sides = [
    {
      hand: ['Park or Skyline rent', 'Penthouse'],
      piles: [pile('blue', jokers), coffee(), essentials()],
    },
    { bank: ['1 money'] },
  ];
  const state = table(sides);
  expect(() => play(state, 'Park or Skyline rent', { district: 'blue' })).toThrow('nothing to');
  expect(dibs.winners(state)).toBeNull();
  const won = put(state, 'Penthouse', 'blue');
  expect(dibs.winners(won)).toEqual([0]);
  expect(won.piles[0]?.filter(({ district }) => district === 'blue')).toHaveLength(2);
});

test('once every card is on the table, the most sets win after one more round', () => {
  const nothing = { drawPile: [], playPile: [] };
  const sides = [{ bank: ['5 money'], piles: [skyline()] }, { piles: [coffee()] }, {}];
  let state: State = { ...table(sides), ...nothing };
  for (let turn = 0; turn < 3; turn++) state = end(state);
  expect(state).toMatchObject({ turn: 0, won: null });
  // With as many sets, money decides.
  expect(dibs.winners(end(state))).toEqual([0]);
  const equal = { ...state, banks: [[], [], []] };
  expect(dibs.winners(end(equal))).toEqual([0, 1]);
});

test('someone who leaves gives their cards to the play pile, and the others carry on', () => {
  const sides = [
    { hand: ['Party', 'Bus'] },
    { hand: ['Tram'], bank: ['5 money'], piles: [skyline()] },
    { bank: ['2 money'] },
  ];
  const leave = (from: State, seat: number) => dibs.leave?.(from, seat, random) as State;
  const asked = play(table(sides), 'Party');
  const without = leave(asked, 1);
  expect(names(without.playPile)).toEqual(
    expect.arrayContaining(['Tram', '5 money', 'Rooftop pool', 'Penthouse']),
  );
  expect(dibs.active(without)).toEqual([2]);
  expect(allCards(without)).toEqual(allCards(asked));
  // What the player who left had asked for is cancelled.
  const other = leave(asked, 0);
  expect(other).toMatchObject({ turn: 1, pending: null, left: [0] });
  const last = leave(other, 1);
  expect(dibs.winners(last)).toEqual([2]);
  expect(dibs.active(last)).toEqual([]);
});

test('nobody can see the cards of others, or tell who has a No way', () => {
  const sides = [
    { hand: ['Party'] },
    { hand: ['No way', 'Bus'], bank: ['5 money'] },
    { hand: ['Tram', 'Ferry'], bank: ['5 money'] },
  ];
  const state = play(table(sides), 'Party');
  const swapped = structuredClone(state);
  swapped.hands = [state.hands[0], state.hands[2], state.hands[1]] as number[][];
  for (const seat of [0, SPECTATOR]) {
    expect(dibs.viewFor(state, seat)).toEqual(dibs.viewFor(swapped, seat));
    expect(dibs.viewFor(state, seat)).not.toHaveProperty('drawPile');
  }
  expect(dibs.viewFor(state, SPECTATOR).hand).toEqual([]);
  expect(names(dibs.viewFor(state, 1).hand)).toEqual(['No way', 'Bus']);
});

test('anything that is not a move is refused', () => {
  for (const input of [
    null,
    'end',
    {},
    { type: 'end' },
    { type: 'bank', card: -1 },
    { type: 'bank', card: 1.5 },
    { type: 'place', card: 1, district: 'purple' },
    { type: 'play', card: 1, doubles: 'x' },
    { type: 'pay', cards: [1, 'x'] },
  ]) {
    expect(dibs.parseMove(input)).toBeUndefined();
  }
  expect(Object.values(ACTIONS).every(({ about }) => about.endsWith('.'))).toBe(true);
});

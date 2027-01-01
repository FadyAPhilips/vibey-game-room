export const DISTRICTS = [
  'brown',
  'sky',
  'pink',
  'orange',
  'red',
  'yellow',
  'green',
  'blue',
  'black',
  'mint',
] as const;
export type District = (typeof DISTRICTS)[number];

export interface About {
  name: string;
  places: string[];
  /** What each place is worth as payment. */
  value: number;
  /** With one card, two cards and so on, up to the complete set. */
  rents: number[];
}

export const ABOUT: Record<District, About> = {
  brown: { name: 'Coffee corner', places: ['Coffee cart', 'Donut shop'], value: 1, rents: [1, 2] },
  sky: {
    name: 'Beach',
    places: ['Ice cream stand', 'Surf shop', 'Beach hut'],
    value: 1,
    rents: [1, 2, 3],
  },
  pink: {
    name: 'Night out',
    places: ['Karaoke bar', 'Arcade', 'Bowling alley'],
    value: 2,
    rents: [1, 2, 4],
  },
  orange: {
    name: 'Food street',
    places: ['Taco truck', 'Noodle bar', 'Pizza place'],
    value: 2,
    rents: [1, 3, 5],
  },
  red: {
    name: 'Show time',
    places: ['Cinema', 'Comedy club', 'Concert hall'],
    value: 3,
    rents: [2, 3, 6],
  },
  yellow: {
    name: 'Market',
    places: ['Flower shop', 'Book shop', 'Toy store'],
    value: 3,
    rents: [2, 4, 6],
  },
  green: {
    name: 'Park',
    places: ['Tree house', 'Boat house', 'Mini golf'],
    value: 4,
    rents: [2, 4, 7],
  },
  blue: { name: 'Skyline', places: ['Rooftop pool', 'Penthouse'], value: 4, rents: [3, 8] },
  black: {
    name: 'Transit',
    places: ['Bus', 'Tram', 'Ferry', 'Cable car'],
    value: 2,
    rents: [1, 2, 3, 4],
  },
  mint: { name: 'Essentials', places: ['Wi-Fi', 'Laundry'], value: 2, rents: [1, 2] },
};
export const sizeOf = (district: District) => ABOUT[district].places.length;

export type Action =
  | 'fresh'
  | 'swipe'
  | 'swap'
  | 'takeover'
  | 'noWay'
  | 'payUp'
  | 'party'
  | 'double'
  | 'terrace'
  | 'tower';

export const ACTIONS: Record<
  Action,
  { name: string; count: number; value: number; short: string; about: string }
> = {
  fresh: {
    name: 'Fresh cards',
    count: 10,
    value: 1,
    short: 'Draw 2 cards',
    about: 'Draw 2 cards.',
  },
  swipe: {
    name: 'Swipe',
    count: 3,
    value: 3,
    short: 'Take a place',
    about: 'Take a place from a player. Complete sets are safe.',
  },
  swap: {
    name: 'Swap',
    count: 3,
    value: 3,
    short: 'Trade places',
    about: 'Swap one of your places with a player. Complete sets are safe.',
  },
  takeover: {
    name: 'Takeover',
    count: 2,
    value: 5,
    short: 'Take a whole set',
    about: 'Take a complete set from a player, with its terrace and tower.',
  },
  noWay: {
    name: 'No way',
    count: 3,
    value: 4,
    short: 'Cancel it',
    about: 'Keep it in your hand, to cancel what someone does to you.',
  },
  payUp: {
    name: 'Pay up',
    count: 3,
    value: 3,
    short: 'A player pays you 5',
    about: 'One player pays you 5.',
  },
  party: {
    name: 'Party',
    count: 3,
    value: 2,
    short: 'Everyone pays you 2',
    about: 'Everyone pays you 2.',
  },
  double: {
    name: 'Double rent',
    count: 2,
    value: 1,
    short: 'With a rent card',
    about: 'Choose a rent card first, and then double it. It counts as a play of its own.',
  },
  terrace: {
    name: 'Terrace',
    count: 3,
    value: 3,
    short: '3 more rent',
    about: '3 more rent for one of your complete sets, but not Transit or Essentials.',
  },
  tower: {
    name: 'Tower',
    count: 2,
    value: 4,
    short: '4 more rent',
    about: '4 more rent for one of your complete sets that has a terrace.',
  },
};

export type Card =
  | { type: 'money'; value: number }
  | { type: 'place'; value: number; districts: [District]; name: string }
  | { type: 'wild'; value: number; districts: [District, District] }
  /** Counts as any colour, and is worth nothing. */
  | { type: 'joker'; value: 0; districts: readonly District[] }
  /** Everyone pays for one of two colours, or one player for any colour. */
  | { type: 'rent'; value: number; districts: readonly District[]; isForOne: boolean }
  | { type: 'action'; value: number; action: Action };

const times = <T>(count: number, item: T): T[] => Array.from({ length: count }, () => item);

const MONEY = { 1: 6, 2: 5, 3: 3, 4: 3, 5: 2, 10: 1 };
const WILDS: [District, District, number, number][] = [
  ['pink', 'orange', 2, 2],
  ['red', 'yellow', 3, 2],
  ['sky', 'brown', 1, 1],
  ['sky', 'black', 4, 1],
  ['blue', 'green', 4, 1],
  ['green', 'black', 4, 1],
  ['mint', 'black', 2, 1],
];
const RENTS: [District, District][] = [
  ['brown', 'sky'],
  ['pink', 'orange'],
  ['red', 'yellow'],
  ['green', 'blue'],
  ['black', 'mint'],
];

/** One deck. Saved matches refer to cards by where they are in here, so never change the order. */
export const DECK: Card[] = [
  ...Object.entries(MONEY).flatMap(([value, count]) =>
    times<Card>(count, { type: 'money', value: Number(value) }),
  ),
  ...DISTRICTS.flatMap((district) =>
    ABOUT[district].places.map(
      (name): Card => ({
        type: 'place',
        value: ABOUT[district].value,
        districts: [district],
        name,
      }),
    ),
  ),
  ...WILDS.flatMap(([a, b, value, count]) =>
    times<Card>(count, { type: 'wild', value, districts: [a, b] }),
  ),
  ...times<Card>(2, { type: 'joker', value: 0, districts: DISTRICTS }),
  ...RENTS.flatMap((districts) =>
    times<Card>(2, { type: 'rent', value: 1, districts, isForOne: false }),
  ),
  ...times<Card>(3, { type: 'rent', value: 3, districts: DISTRICTS, isForOne: true }),
  ...Object.entries(ACTIONS).flatMap(([action, { count, value }]) =>
    times<Card>(count, { type: 'action', value, action: action as Action }),
  ),
];

/** Cards are numbers, which carry on into the second deck. */
export const cardOf = (id: number) => DECK[id % DECK.length] as Card;
export const worthOf = (id: number) => cardOf(id).value;
export const totalOf = (ids: number[]) => ids.reduce((sum, id) => sum + worthOf(id), 0);

export const isJoker = (id: number) => cardOf(id).type === 'joker';
export const isAction = (id: number, action: Action) => {
  const card = cardOf(id);
  return card.type === 'action' && card.action === action;
};
/** The colours that a place or wild can have, or that a rent card is for. */
export const districtsOf = (id: number): readonly District[] => {
  const card = cardOf(id);
  return 'districts' in card ? card.districts : [];
};
export const isPlace = (id: number) => ['place', 'wild', 'joker'].includes(cardOf(id).type);

export function nameOf(id: number): string {
  const card = cardOf(id);
  const names = districtsOf(id).map((district) => ABOUT[district].name);
  switch (card.type) {
    case 'money':
      return `${card.value} money`;
    case 'place':
      return card.name;
    case 'wild':
      return `${names.join(' or ')} wild`;
    case 'joker':
      return 'Any colour wild';
    case 'rent':
      return card.isForOne ? 'Any colour rent' : `${names.join(' or ')} rent`;
    case 'action':
      return ACTIONS[card.action].name;
  }
}

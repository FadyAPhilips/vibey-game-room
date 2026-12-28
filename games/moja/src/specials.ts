import type { GameOption, Options } from '@vibey/engine';

/**
 * The special cards, which the host adds to a game one by one. Like wild cards, they have no colour
 * and go on anything. To make a new one, add it here, its effect to `applyEffect` in index.ts, and
 * its picture to art.tsx.
 */
export const SPECIALS = [
  {
    face: 'half hand',
    id: 'halfHand',
    name: 'Half hand',
    description: 'Drop half the cards in your hand, rounded down. They are picked at random.',
  },
  {
    face: '+8',
    id: 'plusEight',
    name: '+8',
    description: 'The next player draws 8 and misses their turn.',
  },
  {
    face: 'super +4',
    id: 'superPlusFour',
    name: 'Super +4',
    description: 'Everyone else draws 4.',
  },
  {
    face: 'super skip',
    id: 'superSkip',
    name: 'Super skip',
    description: 'Choose who goes next. Everyone before them is skipped.',
  },
  {
    face: 'super reverse',
    id: 'superReverse',
    name: 'Super reverse',
    description:
      'Turns play around. If cards or a roulette are waiting for you, they go back to the player before you.',
  },
  {
    face: 'communism',
    id: 'communism',
    name: 'Communism',
    description: 'All hands are collected, shuffled and dealt out evenly.',
  },
  {
    face: 'deny moja',
    id: 'denyMoja',
    name: 'Deny Moja',
    description: 'Everyone else with only 1 card draws 6.',
  },
  {
    face: 'bleach',
    id: 'bleach',
    name: 'Bleach',
    description: 'Choose a colour, and discard all your cards of that colour.',
  },
  {
    face: 'colour roulette',
    id: 'colorRoulette',
    name: 'Colour roulette',
    description: 'Choose a colour. The next player draws until they get it, and misses their turn.',
  },
  {
    face: 'super colour roulette',
    id: 'superColorRoulette',
    name: 'Super colour roulette',
    description: 'Choose a colour. Everyone else, one after another, draws until they get it.',
  },
  {
    face: 'mirror',
    id: 'mirror',
    name: 'Mirror',
    description: 'Becomes a copy of the last played card, effects included.',
  },
  {
    face: 'reverse +4',
    id: 'reversePlusFour',
    name: 'Reverse +4',
    description: 'Turns play around, so the player behind you draws 4 and misses their turn.',
  },
] as const;

export type Special = (typeof SPECIALS)[number]['face'];

export const SPECIAL_OPTIONS: GameOption[] = SPECIALS.map(({ id, name, description }) => ({
  id,
  type: 'switch',
  name,
  description,
  default: false,
  section: 'Special cards',
}));

export const specialsFrom = (options: Options): Special[] =>
  SPECIALS.filter(({ id }) => options[id] === true).map(({ face }) => face);

export const aboutSpecial = (face: string) => SPECIALS.find((special) => special.face === face);

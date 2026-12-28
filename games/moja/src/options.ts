import type { GameOption, Options } from '@vibey/engine';
import { SPECIAL_OPTIONS } from './specials.ts';

/** The house rules are on at first, because this is how our group plays. */
export const OPTIONS: GameOption[] = [
  {
    id: 'stacking',
    type: 'switch',
    name: 'Stacking',
    description:
      'Answer a draw card with an equal or higher one, and the next player faces the total.',
    default: true,
  },
  {
    id: 'jumpIn',
    type: 'switch',
    name: 'Jump-in',
    description:
      'Play a card out of turn if it is exactly the same as the top one. Play carries on from you.',
    default: true,
  },
  {
    id: 'sevensAndZeros',
    type: 'switch',
    name: 'Sevens and zeros',
    description: 'A 7 swaps your hand with a player you choose. A 0 passes every hand along.',
    default: true,
  },
  {
    id: 'drawUntil',
    type: 'switch',
    name: 'Draw until you can',
    description: 'Drawing goes on until you get a card you can play.',
    default: true,
  },
  {
    id: 'pointLimit',
    type: 'choice',
    name: 'Match length',
    description:
      'Play one round, or go on until someone reaches a number of points and loses. Cards left in your hand are points, and the fewest points win.',
    default: 0,
    choices: [
      { value: 0, label: 'One round' },
      { value: 100, label: '100 points' },
      { value: 200, label: '200 points' },
      { value: 300, label: '300 points' },
      { value: 500, label: '500 points' },
    ],
  },
  {
    id: 'turnSeconds',
    type: 'choice',
    name: 'Turn timer',
    description: 'When time runs out, you draw or take what is waiting, and your turn ends.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 15, label: '15 seconds' },
      { value: 30, label: '30 seconds' },
      { value: 60, label: '1 minute' },
    ],
  },
  ...SPECIAL_OPTIONS,
];

export interface HouseRules {
  stacking: boolean;
  jumpIn: boolean;
  sevensAndZeros: boolean;
  drawUntil: boolean;
}

export const houseRulesFrom = (options: Options): HouseRules => ({
  stacking: options.stacking === true,
  jumpIn: options.jumpIn === true,
  sevensAndZeros: options.sevensAndZeros === true,
  drawUntil: options.drawUntil === true,
});

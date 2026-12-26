import type { GameOption, Options } from '@vibey/engine';
import { MAPS } from './maps.ts';

export const OPTIONS: GameOption[] = [
  {
    id: 'map',
    type: 'choice',
    name: 'Map',
    description: 'Sets how many people can play.',
    default: 0,
    creations: true,
    choices: MAPS.map(({ name, players }, value) => ({
      value,
      label: `${name} (${players.min}–${players.max} players)`,
    })),
  },
  {
    id: 'target',
    type: 'number',
    name: 'Points to win',
    description: 'The first player to reach this on their own turn wins.',
    default: 10,
    min: 5,
    max: 15,
  },
  {
    id: 'gentleStart',
    type: 'switch',
    name: 'Gentle start',
    description: "Until everyone has had two turns, a 7 does nothing and knights can't be played.",
    default: false,
  },
  {
    id: 'fairDice',
    type: 'switch',
    name: 'Fairer dice',
    description:
      'Rolls come from a shuffled deck of all 36 results, so lucky and unlucky streaks are shorter.',
    default: false,
  },
  {
    id: 'protectTrailing',
    type: 'switch',
    name: 'Protect the trailing player',
    description: "The robber can't go beside a player who shows 2 points or fewer.",
    default: false,
  },
  {
    id: 'catchUp',
    type: 'switch',
    name: 'Catch-up tokens',
    description:
      'A roll that gives you nothing earns a token, except a 7. Trade tokens with players, or 4 to the bank for any resource (3 with a 3:1 port).',
    default: false,
  },
  {
    id: 'turnSeconds',
    type: 'choice',
    name: 'Turn timer',
    description:
      'Starts after you roll. Rolling has its own 10 seconds; the robber, discards and free roads have 30.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 30, label: '30 seconds' },
      { value: 60, label: '1 minute' },
      { value: 120, label: '2 minutes' },
      { value: 300, label: '5 minutes' },
    ],
  },
];

export interface HouseRules {
  gentleStart: boolean;
  fairDice: boolean;
  protectTrailing: boolean;
  catchUp: boolean;
}

export const houseRulesFrom = (options: Options): HouseRules => ({
  gentleStart: options.gentleStart === true,
  fairDice: options.fairDice === true,
  protectTrailing: options.protectTrailing === true,
  catchUp: options.catchUp === true,
});

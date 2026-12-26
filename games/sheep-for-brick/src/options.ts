import type { GameOption, Options } from '@vibey/engine';

export const OPTIONS: GameOption[] = [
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
      'A roll that gives you nothing earns a token, except a 7. Swap 4 for any resource on your turn.',
    default: false,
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

/** Tokens needed for one resource. */
export const TOKENS_PER_SWAP = 4;

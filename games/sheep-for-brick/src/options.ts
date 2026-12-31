import type { GameOption, Options } from '@vibey/engine';
import { mapFrom } from './custom.ts';
import { type DeckChoice, exactDeck, parseDeck, USUAL_DECK } from './deck.ts';
import { MAPS } from './maps.ts';
import type { RoguePace } from './rogue.ts';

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
    id: 'mapVote',
    type: 'switch',
    name: 'Vote on the map',
    description:
      'Before anyone builds, players can vote for a new map, as often as most of them want one. The player order is shuffled with it.',
    default: false,
  },
  {
    id: 'moveRoad',
    type: 'switch',
    name: 'Move a starting road',
    description:
      'Once everyone has placed, each player may move one of their roads to another side of the same settlement.',
    default: false,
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
    id: 'discardLimit',
    type: 'number',
    name: 'Card limit',
    description:
      'On a 7, anyone holding more cards than this discards half of them. Tokens are counted apart.',
    default: 7,
    min: 5,
    max: 20,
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
      'A roll that gives you nothing earns a token, except a 7 or if your hex was blocked. Trade tokens with players, or 4 to the bank for any resource (3 with a 3:1 port).',
    default: false,
  },
  {
    id: 'fog',
    type: 'choice',
    name: 'Fog of war',
    description: 'Hides hexes from everyone until someone builds a road or settlement beside them.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 1, label: 'Light: hide numbers' },
      { value: 2, label: 'Full: hide everything' },
    ],
  },
  {
    id: 'chaos',
    type: 'switch',
    name: 'Chaos mode',
    description: 'All the numbers are shuffled again after every roll.',
    default: false,
  },
  {
    id: 'rogue',
    type: 'choice',
    name: 'The Rogue',
    description:
      'A second robber that hops to a random hex and blocks it. Each time, a random player beside it loses a card to the bank. A knight can move it too.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 1, label: 'Moves on every 7' },
      { value: 2, label: 'Moves once a round' },
      { value: 3, label: 'Moves on every roll' },
    ],
  },
  {
    id: 'merchant',
    type: 'switch',
    name: 'The Merchant',
    description:
      'It starts on the desert, and a knight can move it instead of the robber. Everyone beside its hex chooses which resources they get from it.',
    default: false,
  },
  {
    id: 'kingOfTheHill',
    type: 'switch',
    name: 'King of the hill',
    description:
      'Reaching the target is not enough: you also need a clear lead when your next turn starts.',
    default: false,
  },
  {
    id: 'deck',
    type: 'data',
    noun: 'deck',
    name: 'Development cards',
    description: 'The deck, and cards of our own to add to it.',
    default: { ...USUAL_DECK },
    parse: parseDeck,
    settle: (value, options) => exactDeck(value as unknown as DeckChoice, mapFrom(options).deck),
  },
  {
    id: 'turnSeconds',
    type: 'choice',
    name: 'Turn timer',
    description:
      'Starts after you roll. Building, trading and buying a card add 20 seconds, and playing a card adds 40, up to 2 minutes a turn.',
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
  /** Missing in matches from before it could be chosen. */
  discardLimit?: number;
  gentleStart: boolean;
  fairDice: boolean;
  protectTrailing: boolean;
  catchUp: boolean;
  /** Matches from before these rules don't have them. */
  fog?: 'light' | 'full' | null;
  chaos?: boolean;
  rogue?: RoguePace | null;
  merchant?: boolean;
  kingOfTheHill?: boolean;
  moveRoad?: boolean;
}

/** By the value of the option. */
const ROGUE_PACES: (RoguePace | null)[] = [null, 'seven', 'round', 'roll'];

export const houseRulesFrom = (options: Options): HouseRules => ({
  discardLimit: Number(options.discardLimit),
  gentleStart: options.gentleStart === true,
  fairDice: options.fairDice === true,
  protectTrailing: options.protectTrailing === true,
  catchUp: options.catchUp === true,
  fog: options.fog === 2 ? 'full' : options.fog === 1 ? 'light' : null,
  chaos: options.chaos === true,
  rogue: ROGUE_PACES[Number(options.rogue)] ?? null,
  merchant: options.merchant === true,
  kingOfTheHill: options.kingOfTheHill === true,
  moveRoad: options.moveRoad === true,
});

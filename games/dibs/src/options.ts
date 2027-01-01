import type { GameOption } from '@vibey/engine';

export const OPTIONS: GameOption[] = [
  {
    id: 'doubleGame',
    type: 'switch',
    name: 'Double game',
    description:
      'For 2 to 5 players: play with two decks, and collect 6 complete sets of different colours to win.',
    default: false,
  },
  {
    id: 'turnSeconds',
    type: 'choice',
    name: 'Turn timer',
    description:
      'When time runs out, the turn ends. It waits while others answer, who get 20 seconds.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 30, label: '30 seconds' },
      { value: 60, label: '1 minute' },
      { value: 120, label: '2 minutes' },
    ],
  },
];

import type { GameOption } from '@vibey/engine';

export const OPTIONS: GameOption[] = [
  {
    id: 'turnSeconds',
    type: 'choice',
    name: 'Turn timer',
    description: 'When time runs out, a card or contract you can play is chosen at random.',
    default: 0,
    choices: [
      { value: 0, label: 'Off' },
      { value: 15, label: '15 seconds' },
      { value: 30, label: '30 seconds' },
      { value: 60, label: '1 minute' },
    ],
  },
];

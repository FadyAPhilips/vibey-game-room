import type { Card } from './deck.ts';

export const CARDS: Record<Card, { name: string; effect: string }> = {
  knight: { name: 'Knight', effect: 'Move the robber and steal a card.' },
  point: { name: 'Victory point', effect: 'Counts by itself. Only you can see it.' },
  roads: { name: 'Road building', effect: 'Place 2 roads for free.' },
  plenty: { name: 'Year of plenty', effect: 'Take any 2 resources from the bank.' },
  monopoly: { name: 'Monopoly', effect: 'Take all of one resource from everyone.' },
  deny: {
    name: 'Deny Development',
    effect:
      'When someone plays a development card, cancel it. Theirs goes back into the deck. Never on your own turn.',
  },
  personal: {
    name: 'Personal Roll',
    effect: 'After your roll, roll again just for you. A 7 is rolled again.',
  },
  thief: { name: 'Card Thief', effect: 'Take a random development card from a player.' },
  demolish: {
    name: 'Demolitionist',
    effect:
      "Remove a road at the end of someone's line, or turn their city back into a settlement.",
  },
  loaded: { name: 'Loaded Dice', effect: 'Choose your roll instead of rolling, but not a 7.' },
  festival: { name: 'Festival', effect: 'Choose a hex. It pays everyone beside it right away.' },
  tax: {
    name: 'Tax Collector',
    effect: 'Everyone with more cards than you gives you a random one.',
  },
  surveyor: { name: 'Surveyor', effect: 'Swap the numbers of two hexes.' },
  fleet: { name: 'Merchant Fleet', effect: 'Trade 2:1 with the bank for the rest of your turn.' },
  spy: { name: 'Spy', effect: "Look at a player's cards and take one you choose." },
  masquerade: { name: 'Masquerade', effect: 'Swap all your resource cards with another player.' },
};

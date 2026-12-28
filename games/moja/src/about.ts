import { actsAs, nameOf } from './cards.ts';
import type { Card, View } from './index.ts';
import { aboutSpecial } from './specials.ts';

type Table = Pick<View, 'rules' | 'acting' | 'counts' | 'left'>;

/** Numbers that do something in this match. */
export const isMagic = ({ face }: Card, { rules }: Pick<View, 'rules'>) =>
  rules.sevensAndZeros && (face === '7' || face === '0');

/** What a card does when played now, or undefined for one that does nothing. */
export function aboutCard(card: Card, table: Table): string | undefined {
  const about = aboutEffect(actsAs(card, table.acting), table);
  if (card.face !== 'mirror') return about;
  return `A copy of ${nameOf(table.acting)}. ${about ?? ''}`.trim();
}

function aboutEffect(card: Card, table: Table) {
  const isPair = table.counts.length - table.left.length === 2;
  const answer = table.rules.stacking ? ', unless they answer with an equal or higher one' : '';
  switch (card.face) {
    case '7':
      return isMagic(card, table) ? 'Swap hands with a player you choose.' : undefined;
    case '0':
      return isMagic(card, table) ? 'Everyone passes their hand to the next player.' : undefined;
    case 'skip':
      return 'The next player misses their turn.';
    case 'reverse':
      return isPair ? 'The other player misses their turn.' : 'Turns go the other way around.';
    case 'draw two':
      return `The next player draws 2 and misses their turn${answer}.`;
    case 'wild':
      return 'Goes on anything. Choose the next colour.';
    case 'wild draw four':
      return `Goes on anything. Choose the next colour. The next player draws 4 and misses their turn${answer}.`;
    default:
      return aboutSpecial(card.face)?.description;
  }
}

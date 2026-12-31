import { nameOf } from './cards.ts';
import { namesOf } from './contracts.ts';
import type { News, View } from './index.ts';
import { signed } from './ScoreSheet.tsx';

export const logLines = ({ news }: View, nameFor: (seat: number) => string) =>
  news.map((item) => ({ id: item.id, text: describe(item, nameFor) }));

export function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  switch (news.type) {
    case 'deal':
      return `The cards are dealt for kingdom ${news.kingdom + 1}.`;
    case 'announce':
      return `${who} announced ${namesOf(news.contracts)}.`;
    case 'play':
      return `${who} played the ${nameOf(news.card)}.`;
    case 'pass':
      return `${who} passed.`;
    case 'trick':
      return `${who} won the trick${news.points === 0 ? '' : `: ${signed(news.points)}`}.`;
    case 'out':
      return `${who} finished: ${signed(news.points)}.`;
    case 'timeout':
      return `${who} ran out of time.`;
  }
}

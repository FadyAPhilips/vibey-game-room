import { ABOUT, ACTIONS, cardOf, nameOf, totalOf } from './cards.ts';
import type { News, View } from './index.ts';

export const logLines = ({ news }: View, nameFor: (seat: number) => string) =>
  news.map((item) => ({ id: item.id, text: describe(item, nameFor) }));

const listOf = (items: string[]) =>
  items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
export const countOf = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** The cards by name, with all money counted together. */
function namesOf(cards: number[]) {
  const isMoney = (card: number) => cardOf(card).type === 'money';
  const money = totalOf(cards.filter(isMoney));
  return listOf([
    ...(money > 0 ? [`${money} money`] : []),
    ...cards.filter((card) => !isMoney(card)).map(nameOf),
  ]);
}

export function describe(news: News, nameFor: (seat: number) => string): string {
  if (news.type === 'reshuffle') return 'The play pile was shuffled into a new draw pile.';
  if (news.type === 'stuck') {
    const who = listOf(news.winners.map(nameFor));
    return `No cards are left, so the most complete sets win: ${who}.`;
  }
  const who = nameFor(news.seat);
  /** For the middle of a sentence. */
  const whom = (seat: number) => (nameFor(seat) === 'You' ? 'you' : nameFor(seat));
  const isMe = who === 'You';
  switch (news.type) {
    case 'start':
      return `${who} ${isMe ? 'go' : 'goes'} first.`;
    case 'draw':
      return `${who} drew ${countOf(news.count, 'card')}.`;
    case 'bank':
      return `${who} put ${nameOf(news.card)} in the bank${cardOf(news.card).type === 'money' ? '' : ` as ${totalOf([news.card])}`}.`;
    case 'place':
      return `${who} placed ${nameOf(news.card)} in ${ABOUT[news.district].name}.`;
    case 'move':
      return `${who} moved a wild to ${ABOUT[news.district].name}.`;
    case 'build':
      return `${who} put a ${nameOf(news.card).toLowerCase()} on ${ABOUT[news.district].name}.`;
    case 'complete':
      return `${who} completed ${ABOUT[news.district].name}!`;
    case 'fresh':
      return `${who} played ${ACTIONS.fresh.name}.`;
    case 'charge': {
      const from = news.victim === null ? 'everyone' : whom(news.victim);
      if (news.why === 'party') return `${who} threw a party: ${news.amount} from everyone.`;
      if (news.why === 'payUp') return `${who} told ${from} to pay up: ${news.amount}.`;
      const doubled = ['', ', doubled', ', doubled twice'][news.cards.length - 1];
      const place = news.district ? ` for ${ABOUT[news.district].name}` : '';
      return `${who} charged ${from} ${news.amount} rent${place}${doubled}.`;
    }
    case 'paid':
      return `${who} paid ${whom(news.to)} ${totalOf(news.cards)}: ${namesOf(news.cards)}.`;
    case 'broke':
      return `${who} ${isMe ? 'have' : 'has'} nothing to pay with.`;
    case 'want': {
      const from = whom(news.victim);
      const what =
        news.how === 'takeover' ? `all of ${ABOUT[news.district].name}` : namesOf(news.take);
      const how = ACTIONS[news.how].name;
      const give = news.give === null ? '' : ` for ${nameOf(news.give)}`;
      return `${who} played ${how} on ${from}: ${what}${give}.`;
    }
    case 'took': {
      const what =
        news.how === 'takeover' ? `all of ${ABOUT[news.district].name}` : namesOf(news.take);
      const gave = news.give === null ? '' : ` and gave ${nameOf(news.give)}`;
      return `${who} got ${what} from ${whom(news.victim)}${gave}.`;
    }
    case 'noWay':
      return `${who} told ${whom(news.other)}: No way!`;
    case 'discard':
      return `${who} put ${countOf(news.count, 'card')} under the draw pile.`;
    case 'timeout':
      return `${who} ran out of time.`;
    case 'leave':
      return `${who} left. Their cards are in the play pile.`;
    case 'win':
      return `${who} won!`;
  }
}

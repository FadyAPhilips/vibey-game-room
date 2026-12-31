import { isWild, nameOf } from './cards.ts';
import type { News, View } from './index.ts';
import { countOf } from './Players.tsx';

export const logLines = ({ news }: View, nameFor: (seat: number) => string) =>
  news.map((item) => ({ id: item.id, text: describe(item, nameFor) }));

/** What happened lately in this round. Older things are only in the log. */
export function latestOf(news: News[]) {
  const start = news.findLastIndex(({ type }) => type === 'deal');
  return news.slice(Math.max(start, 0)).slice(-3);
}

const cardCount = (count: number) => countOf(count, 'card');

export function describe(news: News, nameFor: (seat: number) => string) {
  const who = nameFor(news.seat);
  /** For the middle of a sentence. */
  const whom = (seat: number) => (nameFor(seat) === 'You' ? 'you' : nameFor(seat));
  const goes = (seat: number) => (nameFor(seat) === 'You' ? 'go' : 'goes');
  switch (news.type) {
    case 'keep':
      return `${who} kept the card.`;
    case 'call':
      return `${who} called “Moja!”`;
    case 'round':
      return `${who} won round ${news.round}.`;
    case 'deal':
      return `Round ${news.round} is dealt. ${who} ${goes(news.seat)} first.`;
    case 'timeout':
      return `${who} ran out of time.`;
    case 'leave':
      return `${who} left. Their cards are back in the draw pile.`;
    case 'catch':
      return `${who} caught ${whom(news.victim)} not calling: ${cardCount(news.took)} extra.`;
    case 'take':
      return `${who} took ${cardCount(news.count)}.`;
    case 'draw':
      if (news.count === 0) return `${who} passed: no cards are left to draw.`;
      return `${who} drew ${news.count === 1 ? 'a card' : cardCount(news.count)}.`;
  }
  const { card, color, jumpedIn, missed, swapped, passed, waiting } = news;
  const verb = jumpedIn ? 'jumped in with' : 'played';
  const as = news.copied ?? card;
  const copy = news.copied ? `, a copy of ${nameOf(news.copied)}` : '';
  const chose = isWild(as) ? ` and chose ${color}` : '';
  const parts = [`${who} ${verb} ${nameOf(card)}${copy}${chose}.`];
  if (swapped !== null) parts.push(`${who} swapped hands with ${whom(swapped)}.`);
  if (passed) parts.push('Every hand moved along.');
  if (news.dealt) parts.push('All cards were dealt again.');
  if (news.dropped > 0) parts.push(`${who} got rid of ${cardCount(news.dropped)}.`);
  if (news.sentTo !== null) parts.push(`${nameFor(news.sentTo)} ${goes(news.sentTo)} next.`);
  if (news.drew.length > 0) {
    const each = news.drew.map(({ seat, count }) => `${whom(seat)} ${count}`);
    parts.push(`Cards drawn: ${each.join(', ')}.`);
  }
  if (waiting?.type === 'stack') parts.push(`${waiting.count} cards are waiting.`);
  if (waiting?.type === 'roulette') parts.push(`The next player draws until ${waiting.color}.`);
  if (missed) {
    const victim = nameFor(missed.seat);
    const isMe = victim === 'You';
    const took = missed.took > 0 ? ` ${isMe ? 'take' : 'takes'} ${cardCount(missed.took)} and` : '';
    parts.push(`${victim}${took} ${isMe ? 'miss your' : 'misses their'} turn.`);
  }
  return parts.join(' ');
}

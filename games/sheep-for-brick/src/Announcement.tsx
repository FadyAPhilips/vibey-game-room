import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './art.tsx';
import { DevelopmentFace } from './CardFace.tsx';
import { CARDS } from './cardNames.ts';
import type { LogEntry } from './log.ts';
import { Figure, HiddenCard, NameTag, SignIcon } from './signs.tsx';

/** Long enough to read. Nobody has to wait for it. */
const SHOWN_MS = 2500;
/** Someone who was away doesn't need all they missed. */
const MOST_WAITING = 3;

type News = LogEntry & {
  type: 'award' | 'lost' | 'robber' | 'rogue' | 'king' | 'reveal' | CardNews;
};
/** Our own development cards that do something to someone. */
type CardNews = 'deny' | 'thief' | 'spy' | 'demolish' | 'masquerade' | 'tax' | 'festival';
const CARD_NEWS: string[] = [
  'deny',
  'thief',
  'spy',
  'demolish',
  'masquerade',
  'tax',
  'festival',
] satisfies CardNews[];
const isNews = (entry: LogEntry): entry is News =>
  entry.type === 'award' ||
  entry.type === 'lost' ||
  entry.type === 'king' ||
  entry.type === 'reveal' ||
  CARD_NEWS.includes(entry.type) ||
  ((entry.type === 'robber' || entry.type === 'rogue') && entry.victim !== null);

/** What to announce now, one thing after another. Nothing from before the page opened. */
export function useNews(log: LogEntry[]): News | null {
  const [seen, setSeen] = useState(log.at(-1)?.id ?? 0);
  const next = log.filter((entry) => entry.id > seen && isNews(entry)).slice(-MOST_WAITING)[0];
  const id = next?.id;
  useEffect(() => {
    if (id === undefined) return;
    const timer = setTimeout(() => setSeen(id), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [id]);
  return (next as News | undefined) ?? null;
}

/** The player it happened to, whose panel lights up. */
export function seatInNews(news: News | null) {
  if (!news) return null;
  if (news.type === 'deny') return news.other;
  return 'victim' in news ? news.victim : news.seat;
}

/** A band across the island. Clicks go through it. */
export function Banner({ news, nameOf }: { news: News | null; nameOf: (seat: number) => string }) {
  return (
    <div className="sfb-banner" aria-live="polite">
      {news && <div key={news.id}>{wordsFor(news, nameOf)}</div>}
    </div>
  );
}

function wordsFor(news: News, nameOf: (seat: number) => string): ReactNode {
  const tag = (seat: number) => (
    <NameTag seat={seat}>{nameOf(seat) === 'You' ? 'you' : nameOf(seat)}</NameTag>
  );
  const who = <NameTag seat={news.seat}>{nameOf(news.seat)}</NameTag>;
  const isMe = nameOf(news.seat) === 'You';
  switch (news.type) {
    case 'award':
    case 'lost': {
      const award =
        news.type === 'award' && news.award === 'army' ? 'largest army' : 'longest road';
      return (
        <>
          <SignIcon name={award === 'largest army' ? 'knights' : 'road'} />
          {who}
          {news.type === 'lost' ? 'lost' : isMe ? 'have' : 'has'} the {award}
          <strong> {news.type === 'lost' ? '−2' : '+2'}</strong>
        </>
      );
    }
    case 'king':
      return (
        <>
          <SignIcon name="crown" />
          {who} {isMe ? 'are' : 'is'} king of the hill
        </>
      );
    case 'reveal':
      return (
        <>
          <DevelopmentFace card="point" />
          {who} {isMe ? 'have' : 'has'} {news.points} points
          <strong> (+{news.count})</strong>
        </>
      );
    case 'deny':
      return (
        <>
          <DevelopmentFace card="deny" />
          {who} denied {tag(news.other)} the {CARDS[news.card].name}
        </>
      );
    case 'thief':
      return (
        <>
          <DevelopmentFace card="thief" />
          {who} took a development card from {tag(news.victim)}
        </>
      );
    case 'spy':
      return (
        <>
          <DevelopmentFace card="spy" />
          {who} spied on {tag(news.victim)}
        </>
      );
    case 'demolish':
      return (
        <>
          <DevelopmentFace card="demolish" />
          {who} demolished a {news.piece} of {tag(news.victim)}
        </>
      );
    case 'masquerade':
      return (
        <>
          <DevelopmentFace card="masquerade" />
          {who} swapped cards with {tag(news.victim)}
        </>
      );
    case 'tax':
      return (
        <>
          <DevelopmentFace card="tax" />
          {who} collected taxes from
          {news.taken.map(({ seat }) => (
            <Fragment key={seat}> {tag(seat)}</Fragment>
          ))}
        </>
      );
    case 'festival':
      return (
        <>
          <DevelopmentFace card="festival" />
          {who} {isMe ? 'hold' : 'holds'} a festival
        </>
      );
    case 'robber':
      return (
        <>
          <Figure name="robber" />
          {who} robbed {tag(news.victim as number)}
        </>
      );
    case 'rogue':
      return (
        <>
          <Figure name="rogue" />
          The Rogue robbed {tag(news.victim as number)}
        </>
      );
  }
}

/** The stolen card on its way from the victim to the thief, or into the sea for the Rogue. */
export function FlyingCard({ news }: { news: News & { type: 'robber' | 'rogue' } }) {
  const card = useRef<HTMLSpanElement>(null);
  const { victim, seat, type, resource } = news;
  useLayoutEffect(() => {
    const flying = card.current;
    const game = flying?.closest('.sfb');
    if (!flying || !game || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const placeOf = (selector: string) => {
      const box = game.querySelector(selector)?.getBoundingClientRect();
      if (!box) return;
      // On small screens a panel can be scrolled out of sight.
      const x = Math.min(Math.max(box.left + box.width / 2, 20), window.innerWidth - 20);
      return { x, y: box.top + box.height / 2 };
    };
    const from = placeOf(`[data-seat="${victim}"]`);
    const to = placeOf(type === 'rogue' ? '.sfb-sea' : `[data-seat="${seat}"]`);
    if (!from || !to) return;
    const sea = placeOf('.sfb-sea') ?? to;
    // By way of the island, where everyone is looking.
    const middle = { x: (from.x + to.x + sea.x) / 3, y: (from.y + to.y + sea.y) / 3 };
    const at = ({ x, y }: { x: number; y: number }, size: number) =>
      `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${size})`;
    const flight = flying.animate(
      [
        { transform: at(from, 0.8), opacity: 1 },
        { transform: at(middle, 1.7), opacity: 1, offset: 0.5 },
        { transform: at(to, 0.8), opacity: 1 },
      ],
      { duration: 1400, easing: 'ease-in-out' },
    );
    return () => flight.cancel();
  }, [victim, seat, type]);
  return (
    <span ref={card} className="sfb-flying" aria-hidden="true">
      {resource ? <Icon resource={resource} /> : <HiddenCard />}
    </span>
  );
}

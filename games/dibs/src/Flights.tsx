import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CardBack, CardFace } from './art.tsx';
import type { News } from './index.ts';

const FLIGHT_MS = 650;
const APART_MS = 110;
/** More than this at once is only confusing, such as after being away. */
const MOST_CARDS = 10;

interface Flight {
  key: string;
  /** Null for a card that only its owner may see. */
  card: number | null;
  /** The `data-spot` of where it comes from and goes to. */
  from: string;
  to: string;
}

const hand = (seat: number) => `hand-${seat}`;
const side = (seat: number) => `side-${seat}`;

function flightsOf(news: News): Flight[] {
  const fly = (cards: (number | null)[], from: string, to: string) =>
    cards.map((card, i) => ({ key: `${news.id}-${from}-${i}`, card, from, to }));
  const hidden = (count: number) => Array.from({ length: count }, () => null);
  switch (news.type) {
    case 'draw':
      return fly(hidden(news.count), 'draw', hand(news.seat));
    case 'discard':
      return fly(hidden(news.count), hand(news.seat), 'draw');
    case 'bank':
    case 'place':
    case 'build':
      return fly([news.card], hand(news.seat), side(news.seat));
    case 'fresh':
    case 'want':
    case 'noWay':
      return fly([news.card], hand(news.seat), 'played');
    case 'charge':
      return fly(news.cards, hand(news.seat), 'played');
    case 'paid':
      return fly(news.cards, side(news.seat), side(news.to));
    case 'took':
      return [
        ...fly(news.take, side(news.victim), side(news.seat)),
        ...(news.give === null ? [] : fly([news.give], side(news.seat), side(news.victim))),
      ];
    default:
      return [];
  }
}

/** Shows cards on their way to where they already are in the view. */
export function Flights({ news }: { news: News[] }) {
  const last = news.at(-1)?.id ?? 0;
  const [seen, setSeen] = useState(last);
  const flights = news
    .filter(({ id }) => id > seen)
    .flatMap(flightsOf)
    .slice(-MOST_CARDS);
  const wait = FLIGHT_MS + flights.length * APART_MS;
  useEffect(() => {
    if (last === seen) return;
    const timer = setTimeout(() => setSeen(last), wait);
    return () => clearTimeout(timer);
  }, [last, seen, wait]);
  return flights.map(({ key, ...flight }, i) => <Flying key={key} {...flight} order={i} />);
}

function Flying({ card, from, to, order }: Omit<Flight, 'key'> & { order: number }) {
  const flying = useRef<HTMLSpanElement>(null);
  const delay = useRef(order * APART_MS).current;
  useLayoutEffect(() => {
    const board = flying.current?.closest('.dibs');
    if (!flying.current || !board) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const placeOf = (spot: string) => {
      const box = board.querySelector(`[data-spot~="${spot}"]`)?.getBoundingClientRect();
      // Small screens hide some of it.
      if (!box?.width) return;
      // It can be scrolled out of sight.
      const within = (at: number, size: number) => Math.min(Math.max(at, 30), size - 30);
      const x = within(box.left + box.width / 2, window.innerWidth);
      const y = within(box.top + box.height / 2, window.innerHeight);
      return `translate(${x}px, ${y}px) translate(-50%, -50%)`;
    };
    const [start, end] = [placeOf(from), placeOf(to)];
    if (!start || !end) return;
    const flight = flying.current.animate(
      [
        { transform: `${start} scale(0.7)`, opacity: 1 },
        { transform: `${end} scale(0.7)`, opacity: 1, offset: 0.85 },
        { transform: `${end} scale(0.5)`, opacity: 0 },
      ],
      { duration: FLIGHT_MS, delay, easing: 'ease-in-out', fill: 'backwards' },
    );
    return () => flight.cancel();
  }, [from, to, delay]);
  return (
    <span ref={flying} className="dibs-flying" aria-hidden="true">
      {card === null ? <CardBack /> : <CardFace card={card} />}
    </span>
  );
}

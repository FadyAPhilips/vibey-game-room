import type { ReactNode } from 'react';
import {
  ACE,
  type Card,
  JACK,
  KING,
  nameOf,
  QUEEN,
  rankOf,
  type Suit,
  signOf,
  suitOf,
} from './cards.ts';

export const SHAPES: Record<Suit, ReactNode> = {
  spades: (
    <path d="M12 2C9 7 3 10 3 15a4.6 4.6 0 0 0 7.6 3.4L9 22h6l-1.6-3.6A4.6 4.6 0 0 0 21 15c0-5-6-8-9-13Z" />
  ),
  hearts: (
    <path d="M12 21.5C6 16.5 2.5 13 2.5 8.5a5 5 0 0 1 9.5-2.2 5 5 0 0 1 9.5 2.2c0 4.5-3.5 8-9.5 13Z" />
  ),
  clubs: (
    <path d="M12 2a4.7 4.7 0 0 0-4 7.2A4.7 4.7 0 1 0 10.7 17L9 22h6l-1.7-5A4.7 4.7 0 1 0 16 9.2 4.7 4.7 0 0 0 12 2Z" />
  ),
  diamonds: <path d="M12 1.5 20 12l-8 10.5L4 12Z" />,
};

export function SuitSymbol({ suit }: { suit: Suit }) {
  return (
    <svg className={`trix-symbol trix-${suit}`} viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[suit]}
    </svg>
  );
}

/** What the jack, queen and king wear. */
const HATS: Record<number, ReactNode> = {
  [JACK]: (
    <>
      <path d="M8 22c1-9 8-14 17-13 8 1 9 7 15 13Z" />
      <path className="trix-trim" d="M5 21h38v5H5Z" />
      <path className="trix-trim" d="M31 13c2-7 7-10 12-10-1 6-4 10-10 12Z" />
    </>
  ),
  [QUEEN]: (
    <>
      <path d="M6 25 9 11l8 7 7-13 7 13 8-7 3 14Z" />
      <circle className="trix-trim" cx="24" cy="5" r="3" />
      <circle className="trix-trim" cx="9" cy="10" r="2.5" />
      <circle className="trix-trim" cx="39" cy="10" r="2.5" />
    </>
  ),
  [KING]: (
    <>
      <path d="M6 25V8l9 7 9-12 9 12 9-7v17Z" />
      <path className="trix-trim" d="M6 20h36v5H6ZM22.5 7h3v10h-3ZM19 10.5h10v3H19Z" />
    </>
  ),
};

/** The front of a card. Screen readers hear its name. */
export function CardFace({ card }: { card: Card }) {
  const suit = suitOf(card);
  const rank = rankOf(card);
  const hat = HATS[rank];
  return (
    <span className={`trix-card trix-${suit}`} role="img" aria-label={nameOf(card)}>
      <span className="trix-corner">
        {signOf(rank)}
        <SuitSymbol suit={suit} />
      </span>
      {hat ? (
        <span className="trix-court">
          <svg viewBox="0 0 48 28" aria-hidden="true">
            {hat}
          </svg>
          {signOf(rank)}
        </span>
      ) : (
        <span className={rank === ACE ? 'trix-middle trix-ace' : 'trix-middle'}>
          <SuitSymbol suit={suit} />
        </span>
      )}
    </span>
  );
}

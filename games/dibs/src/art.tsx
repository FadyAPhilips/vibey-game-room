import type { CSSProperties, ReactNode } from 'react';
import { ABOUT, ACTIONS, type Action, cardOf, type District } from './cards.ts';

/** How each part of town looks: its symbol, its colour, and what can be read on that colour. */
export const LOOKS: Record<District, { symbol: ReactNode; color: string; ink: string }> = {
  brown: {
    symbol: (
      <path d="M4 8h12v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Zm12 1h2a3 3 0 0 1 0 7h-2v-2h2a1 1 0 0 0 0-3h-2ZM7 2h2v4H7Zm4 0h2v4h-2Z" />
    ),
    color: '#8a5a34',
    ink: '#fff',
  },
  sky: {
    symbol: (
      <path d="M12 2a10 9 0 0 1 10 9H13v8a3 3 0 0 1-6 0h2a1 1 0 0 0 2 0v-8H2A10 9 0 0 1 12 2Z" />
    ),
    color: '#8fd3ee',
    ink: '#123a4a',
  },
  pink: {
    symbol: <path d="M9 4 20 2v13.5a3.5 3 0 1 1-2-2.7V7L11 8.4v9.1a3.5 3 0 1 1-2-2.7Z" />,
    color: '#c93a7c',
    ink: '#fff',
  },
  orange: {
    symbol: (
      <path
        fillRule="evenodd"
        d="M2 5c6-4 14-4 20 0l-1.3 2.6c-5.3-3.3-12-3.3-17.4 0ZM4.3 9c4.6-2.7 10.8-2.7 15.4 0L12 23ZM10 11a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2Zm4.5 0a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6Z"
      />
    ),
    color: '#ef8a2b',
    ink: '#2f1700',
  },
  red: {
    symbol: (
      <path d="m12 1.5 3.2 6.9 7.5.9-5.5 5.2 1.4 7.4L12 18.2l-6.6 3.7 1.4-7.4L1.3 9.3l7.5-.9Z" />
    ),
    color: '#c62a31',
    ink: '#fff',
  },
  yellow: {
    symbol: (
      <path
        fillRule="evenodd"
        d="M7 8V7a5 5 0 0 1 10 0v1h4l-1.5 14h-15L3 8Zm2 0h6V7a3 3 0 0 0-6 0Z"
      />
    ),
    color: '#f4cd3a',
    ink: '#3a2c00',
  },
  green: {
    symbol: <path d="M12 1 19 10h-3l5 7h-7.5v6h-3v-6H3l5-7H5Z" />,
    color: '#287d43',
    ink: '#fff',
  },
  blue: {
    symbol: (
      <path
        fillRule="evenodd"
        d="M11 1h2v3h3v5h4v14H4V9h4V4h3ZM10 7v2h4V7ZM7 12v2h3v-2Zm7 0v2h3v-2Zm-7 5v2h3v-2Zm7 0v2h3v-2Z"
      />
    ),
    color: '#2a4fb8',
    ink: '#fff',
  },
  black: {
    symbol: (
      <path
        fillRule="evenodd"
        d="M5 3h14a2 2 0 0 1 2 2v14h-2v2.5h-3V19H8v2.5H5V19H3V5a2 2 0 0 1 2-2Zm0 3v6h14V6Zm1.5 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm11 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z"
      />
    ),
    color: '#2b2b33',
    ink: '#fff',
  },
  mint: {
    symbol: (
      <path d="M12 4c4.3 0 8.1 1.7 11 4.5l-2.2 2.3A12.5 12.5 0 0 0 3.2 10.8L1 8.5A15.7 15.7 0 0 1 12 4Zm0 6c2.6 0 5 1 6.8 2.7l-2.3 2.3a6.5 6.5 0 0 0-9 0l-2.3-2.3A9.8 9.8 0 0 1 12 10Zm0 6 3 3-3 3-3-3Z" />
    ),
    color: '#a9dfc4',
    ink: '#12412c',
  },
};

const cards = <path d="M3 5h11v15H3Zm13-1.5 5 1.3-3.5 13.5-1.5-.4Z" />;
const coin = (
  <path fillRule="evenodd" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.5 4h3v12h-3Z" />
);

const ACTION_LOOKS: Record<Action, { symbol: ReactNode; color: string }> = {
  fresh: { symbol: cards, color: '#1b7a7a' },
  swipe: {
    symbol: (
      <path d="M7 11V5a1.5 1.5 0 0 1 3 0V3a1.5 1.5 0 0 1 3 0v1.5a1.5 1.5 0 0 1 3 0V7a1.5 1.5 0 0 1 3 0v8a8 8 0 0 1-8 8c-3.5 0-5-1.7-6.5-4.5L2 13.5c1-1.5 3-1 5 1.5Z" />
    ),
    color: '#7a4bb5',
  },
  swap: {
    symbol: <path d="M7 4v4h13v3H7v4L1 9.5Zm10 7v4H4v3h13v4l6-5.5Z" />,
    color: '#2f6fb0',
  },
  takeover: {
    symbol: <path d="m3 6 4.5 4L12 3l4.5 7L21 6l-1.5 11h-15Zm1.5 13h15v2.5h-15Z" />,
    color: '#a5521a',
  },
  noWay: {
    symbol: <path fillRule="evenodd" d="M8 1h8l7 7v8l-7 7H8l-7-7V8Zm-1 9.5v3h10v-3Z" />,
    color: '#c8362f',
  },
  payUp: { symbol: coin, color: '#8a6a10' },
  party: {
    symbol: (
      <path d="M2 22 8 8l8 8Zm11-20 1.5 4L13 7l-1.5-4Zm8 8-4 1.5-.6-1.5 4-1.5Zm-3-7 1.5 1.5-4 4L14 7Z" />
    ),
    color: '#b8357a',
  },
  double: {
    symbol: (
      <path d="M3 8 5 6l4 4 4-4 2 2-4 4 4 4-2 2-4-4-4 4-2-2 4-4Zm13 3c0-5 7-5 7-1 0 2-2 4-4 6h4v2h-7v-2c2-2 5-4 5-6 0-1.5-3-1.5-3 1Z" />
    ),
    color: '#4b4b57',
  },
  terrace: {
    symbol: (
      <path d="M12 2a10 7 0 0 1 10 7h-9v5h8v8h-2v-3h-3v3h-2v-6h-4v6H8v-3H5v3H3v-8h8V9H2a10 7 0 0 1 10-7Z" />
    ),
    color: '#2f7d5a',
  },
  tower: { symbol: LOOKS.blue.symbol, color: '#35508f' },
};

const NOTES: Record<number, string> = {
  1: '#e9dfc0',
  2: '#f3b9a0',
  3: '#bfe0b4',
  4: '#b4d3ee',
  5: '#d3bfec',
  10: '#f6cf6a',
};

const Icon = ({ children }: { children: ReactNode }) => (
  <svg className="dibs-icon" viewBox="0 0 24 24" aria-hidden="true">
    {children}
  </svg>
);
export const DistrictIcon = ({ district }: { district: District }) => (
  <Icon>{LOOKS[district].symbol}</Icon>
);
export const CardsIcon = () => <Icon>{cards}</Icon>;
export const CoinIcon = () => <Icon>{coin}</Icon>;
export const BuildingIcon = ({ building }: { building: 'terrace' | 'tower' }) => (
  <Icon>{ACTION_LOOKS[building].symbol}</Icon>
);

/** The colours of a part of town, and of the other one on cards for two. */
export function colorsOf(district: District, other?: District) {
  const { color, ink } = LOOKS[district];
  const second = other && LOOKS[other];
  return {
    '--c': color,
    '--k': ink,
    ...(second && { '--c2': second.color, '--k2': second.ink }),
  } as CSSProperties;
}

const RAINBOW = (['red', 'orange', 'yellow', 'green', 'sky', 'blue', 'pink'] as const)
  .map((district) => LOOKS[district].color)
  .join(', ');

const Head = ({ value, children }: { value: number; children: ReactNode }) => (
  <span className="dibs-head">
    <b className="dibs-value">{value || '–'}</b>
    <span>{children}</span>
  </span>
);

/** The front of a card. Whatever shows it also has to name it. */
export function CardFace({ card, count = 0 }: { card: number; count?: number }) {
  const about = cardOf(card);
  switch (about.type) {
    case 'money':
      return (
        <span
          className="dibs-card dibs-money"
          style={{ '--c': NOTES[about.value] } as CSSProperties}
          aria-hidden="true"
        >
          <b className="dibs-value">{about.value}</b>
          <strong>{about.value}</strong>
        </span>
      );
    case 'place': {
      const [district] = about.districts;
      const { rents } = ABOUT[district];
      return (
        <span className="dibs-card dibs-place" style={colorsOf(district)} aria-hidden="true">
          <Head value={about.value}>{about.name}</Head>
          <span className="dibs-scene">
            <DistrictIcon district={district} />
          </span>
          <span className="dibs-rents">
            {rents.map((rent, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the rent for 1 card, 2 cards and so on
              <i key={i} className={rentClass(i + 1, count, rents.length)}>
                {rent}
              </i>
            ))}
          </span>
        </span>
      );
    }
    case 'wild': {
      const [a, b] = about.districts;
      return (
        <span className="dibs-card dibs-place" style={colorsOf(a, b)} aria-hidden="true">
          <Head value={about.value}>Wild</Head>
          <span className="dibs-scene dibs-two">
            <DistrictIcon district={a} />
            <DistrictIcon district={b} />
          </span>
          <span className="dibs-foot">{ABOUT[b].name}</span>
        </span>
      );
    }
    case 'joker':
      return (
        <span
          className="dibs-card dibs-place dibs-joker"
          style={{ '--rainbow': RAINBOW } as CSSProperties}
          aria-hidden="true"
        >
          <Head value={0}>Any colour</Head>
          <span className="dibs-scene">★</span>
          <span className="dibs-foot">Wild</span>
        </span>
      );
    case 'rent': {
      const [a, b] = about.districts as [District, District];
      return (
        <span
          className="dibs-card dibs-rent"
          style={about.isForOne ? ({ '--rainbow': RAINBOW } as CSSProperties) : colorsOf(a, b)}
          aria-hidden="true"
        >
          <Head value={about.value}>Rent</Head>
          {about.isForOne ? (
            <span className="dibs-disc dibs-any">★</span>
          ) : (
            <span className="dibs-disc dibs-split">
              <DistrictIcon district={a} />
              <DistrictIcon district={b} />
            </span>
          )}
          <span className="dibs-about">
            {about.isForOne ? 'One player pays you' : 'Everyone pays you'}
          </span>
        </span>
      );
    }
    case 'action': {
      const { name, short } = ACTIONS[about.action];
      const { symbol, color } = ACTION_LOOKS[about.action];
      return (
        <span
          className="dibs-card dibs-action"
          style={{ '--c': color } as CSSProperties}
          aria-hidden="true"
        >
          <Head value={about.value}>{name}</Head>
          <span className="dibs-disc">
            <Icon>{symbol}</Icon>
          </span>
          <span className="dibs-about">{short}</span>
        </span>
      );
    }
  }
}

function rentClass(cards: number, count: number, size: number) {
  const names = [cards === size && 'dibs-full', cards === count && 'dibs-now'].filter(Boolean);
  return names.join(' ') || undefined;
}

export const CardBack = () => (
  <span className="dibs-card dibs-back" aria-hidden="true">
    Dibs
  </span>
);

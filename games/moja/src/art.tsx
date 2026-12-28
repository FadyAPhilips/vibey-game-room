import { aboutCard, isMagic } from './about.ts';
import { COLORS, isWild, nameOf } from './cards.ts';
import type { Card, Color, Face, View } from './index.ts';
import { aboutSpecial } from './specials.ts';

/** Every colour has its own symbol, so nobody has to tell the colours apart. */
const SYMBOLS: Record<Color, string> = {
  yellow:
    'M5 .5 6.200 3.300 9 2.400 7.600 5 9 7.600 6.200 6.700 5 9.500 3.800 6.700 1 7.600 2.400 5 1 2.400 3.800 3.300z',
  red: 'M5 9C1.500 6.500.7 5 .7 3.500.7 1 3.900.4 5 2.700 6.100.4 9.300 1 9.300 3.500 9.300 5 8.500 6.500 5 9z',
  green: 'M1 9C.5 3.500 3.500 1 9 1c0 5.500-2.500 8.500-7 7.200L5.500 4.500',
  blue: 'M6.500.8a4.300 4.300 0 1 0 2.800 6A3.700 3.700 0 0 1 6.500.8z',
};

export function ColorSymbol({ color }: { color: Color }) {
  return (
    <svg viewBox="0 0 10 10" className="moja-symbol" aria-hidden="true">
      <path d={SYMBOLS[color]} />
    </svg>
  );
}

/** Two arrows for reverse, and a hopping one for skip. */
const SKIP = 'M1 7.500C2 2.500 7 2 8.500 6.500M8.900 3.600 8.600 6.700 5.700 6M4.700 8.500h.6';
const REVERSE = 'M1.500 3.500h7M6.500 1.500l2 2-2 2M8.500 7h-7M3.500 5l-2 2 2 2';
const WHEEL = 'M5 1a4 4 0 1 0 0 8 4 4 0 0 0 0-8M5 1v8M1 5h8';
const PICTURES: Partial<Record<Face, string>> = {
  skip: SKIP,
  reverse: REVERSE,
  'super skip': SKIP,
  'super reverse': REVERSE,
  bleach: 'M5 1C3 4 2 5.200 2 6.500a3 3 0 0 0 6 0C8 5.200 7 4 5 1z',
  'colour roulette': WHEEL,
  'super colour roulette': WHEEL,
  mirror: 'M5 1v8M3.500 3 1 5l2.500 2M6.500 3 9 5 6.500 7',
};
const SHORT: Partial<Record<Face, string>> = {
  'draw two': '+2',
  'wild draw four': '+4',
  'half hand': '½',
  '+8': '+8',
  'super +4': '+4',
  communism: '=',
  'deny moja': '+6',
  'reverse +4': '+4',
};

const STARS = [
  [16, 52, 11],
  [40, 14, 8],
  [80, 17, 14],
  [62, 28, 6],
  [87, 48, 8],
  [12, 76, 7],
  [27, 94, 11],
  [82, 82, 13],
  [57, 98, 7],
];
/** Four points each, unlike the star that stands for yellow. */
const STARRY = STARS.map(
  ([x, y, r]) =>
    `M${x} ${y}m0-${r}q0 ${r} ${r} ${r}q-${r} 0-${r} ${r}q0-${r}-${r}-${r}q${r} 0 ${r}-${r}z`,
).join('');
const MAGIC: Partial<Record<Face, string>> = { '7': 'Swap hands', '0': 'Pass hands' };

/** The front of a card. Its name is there for screen readers. */
export function CardFace({ card, view }: { card: Card; view: View }) {
  const { color, face } = card;
  const picture = PICTURES[face];
  const special = aboutSpecial(face);
  const magic = isMagic(card, view) ? MAGIC[face] : undefined;
  const label = special?.name ?? magic;
  const sign = picture ? (
    <svg viewBox="0 0 10 10" className="moja-picture" aria-hidden="true">
      <path d={picture} />
    </svg>
  ) : (
    (SHORT[face] ?? (isWild(card) ? '★' : face))
  );
  return (
    <span
      className={`moja-card moja-${color ?? 'wild'} ${special ? 'moja-special' : ''} ${magic ? 'moja-magic' : ''}`}
      data-name={special?.name ?? nameOf(card)}
      data-about={aboutCard(card, view)}
    >
      <span className="moja-words">{nameOf(card)}</span>
      {color && (
        <span className="moja-mark" aria-hidden="true">
          <ColorSymbol color={color} />
        </span>
      )}
      {magic && (
        <svg viewBox="0 0 100 126" className="moja-stars" aria-hidden="true">
          <path d={STARRY} />
        </svg>
      )}
      {/* Enough to recognise a card that is mostly covered by the next one. */}
      <span className="moja-corner" aria-hidden="true">
        <span className={color ? undefined : 'moja-all'}>
          {(color ? [color] : COLORS).map((c) => (
            <span key={c} className={color ? undefined : `moja-${c}`}>
              <ColorSymbol color={c} />
            </span>
          ))}
        </span>
        {sign}
      </span>
      <span className="moja-face" aria-hidden="true">
        {sign}
      </span>
      {label && (
        <span className="moja-label" aria-hidden="true">
          {label}
        </span>
      )}
    </span>
  );
}

/** Two arrows around the piles, showing which way turns go. */
export function Direction({ direction }: { direction: 1 | -1 }) {
  return (
    <span className={direction === 1 ? 'moja-way' : 'moja-way moja-back-way'}>
      <span className="moja-words">
        Turns go {direction === 1 ? 'clockwise' : 'anticlockwise'}.
      </span>
      <svg viewBox="-50 -50 100 100" aria-hidden="true">
        <path d="M-45 8A46 46 0 0 1 30-34M22-42 31-33 20-28M45-8A46 46 0 0 1-30 34M-22 42-31 33-20 28" />
      </svg>
    </span>
  );
}

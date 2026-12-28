import { CardFace, SuitSymbol } from './CardFace.tsx';
import { ACE, cardOf, LOWEST, nameOf, SUITS, signOf } from './cards.ts';
import type { View } from './index.ts';

const RANKS = Array.from({ length: ACE - LOWEST + 1 }, (_, i) => LOWEST + i);
/** Who sits at the bottom: this player, or the first one for someone watching. */
export const nearestTo = (seat: number) => Math.max(seat, 0);
/** Where a card lies, seen from this player. Play goes counter-clockwise, so the next is on the right. */
export const SIDES = ['bottom', 'right', 'top', 'left'] as const;
export const sideOf = (player: number, seat: number, playerCount: number) =>
  SIDES[(player - nearestTo(seat) + playerCount) % playerCount];

/** The cards of this trick, or of the last one until someone leads again. */
export function Trick({ view, seat, players }: { view: View; seat: number; players: string[] }) {
  const { trick, lastTrick } = view;
  const isLast = trick.length === 0 && lastTrick !== null;
  const cards = isLast ? lastTrick.cards : trick;
  return (
    <ul aria-label={isLast ? 'Last trick' : 'This trick'} className="trix-trick">
      {cards.map(({ seat: player, card }) => (
        <li
          key={card}
          className={[
            `trix-${sideOf(player, seat, players.length)}`,
            isLast && player === lastTrick.winner && 'trix-won',
            isLast && player !== lastTrick.winner && 'trix-lost',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          <CardFace card={card} />
          <span className="trix-words"> from {player === seat ? 'you' : players[player]}</span>
        </li>
      ))}
    </ul>
  );
}

/** One row for each suit, which grows both ways from its jack. */
export function Columns({ view }: { view: View }) {
  const latest = view.news.findLast((news) => news.type === 'play')?.card;
  return (
    <ul aria-label="Cards on the table" className="trix-rows">
      {SUITS.map((suit) => {
        const column = view.columns[suit];
        const range = column
          ? `${nameOf(cardOf(suit, column.low))} up to ${nameOf(cardOf(suit, column.high))}`
          : `${suit}: waiting for the jack`;
        return (
          <li key={suit} className={`trix-${suit}`}>
            <span className="trix-words">{range}</span>
            <SuitSymbol suit={suit} />
            {RANKS.map((rank) => {
              const isOut = column !== null && rank >= column.low && rank <= column.high;
              const state = isOut ? 'trix-out' : 'trix-empty';
              const isLatest = isOut && cardOf(suit, rank) === latest;
              return (
                <span
                  key={rank}
                  aria-hidden="true"
                  className={`trix-slot ${state}${isLatest ? ' trix-latest' : ''}`}
                >
                  {signOf(rank)}
                </span>
              );
            })}
          </li>
        );
      })}
    </ul>
  );
}

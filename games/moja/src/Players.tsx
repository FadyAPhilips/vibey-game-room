import type { Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import type { CSSProperties } from 'react';
import type { View } from './index.ts';

/**
 * Where someone sits around the table, in turn order from the left. This player is at the bottom.
 * Both run from -1 to 1, with down as positive.
 */
export function placeOf(player: number, seat: number, playerCount: number) {
  const steps = (player - seat + playerCount) % playerCount;
  if (steps === 0) return { x: 0, y: 1 };
  const even = ((200 - (220 * steps) / playerCount) * Math.PI) / 180;
  // The table is wide, so seats at the sides need larger steps to be as far apart.
  const angle = even + 0.2 * Math.sin(2 * even);
  return { x: Math.cos(angle), y: -Math.sin(angle) };
}

export const asVariables = ({ x, y }: { x: number; y: number }) =>
  ({ '--x': x.toFixed(3), '--y': y.toFixed(3) }) as CSSProperties;

/** Such as "1 card" or "20 points". */
export const countOf = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`;

/** Everyone else, in seat order. */
export function Players({
  view,
  seat,
  players,
  pictures,
  onCatch,
}: {
  view: View;
  seat: number;
  players: string[];
  pictures: Picture[];
  /** Left out while this player can't act. */
  onCatch: ((player: number) => void) | undefined;
}) {
  const order = players.slice(1).map((_, i) => (seat + i + 1) % players.length);
  const isOver = view.allHands !== null;
  const isNext = (player: number) => !isOver && player === view.next && player !== view.turn;
  function playerClass(player: number) {
    if (view.left.includes(player)) return 'moja-gone';
    return !isOver && player === view.turn ? 'moja-turn' : undefined;
  }
  return (
    <section aria-label="Players" className="moja-players">
      <ul>
        {order.map((player) => {
          const count = view.counts[player] ?? 0;
          return (
            <li
              key={player}
              className={playerClass(player)}
              style={asVariables(placeOf(player, seat, players.length))}
            >
              <Avatar picture={pictures[player] ?? 'sheep'} className="moja-avatar" />
              <strong>{players[player]}</strong>
              {view.left.includes(player) ? (
                <span>Left</span>
              ) : (
                <span className="moja-count">
                  {count}
                  <span className="moja-words"> {count === 1 ? 'card' : 'cards'}</span>
                </span>
              )}
              {view.called.includes(player) && <em className="moja-said">Moja!</em>}
              {isNext(player) && (
                <small>
                  Next
                  {view.pointLimit > 0 && ` · ${view.totals[player]}`}
                </small>
              )}
              {view.pointLimit > 0 && !isNext(player) && (
                <small className="moja-points">{countOf(view.totals[player] ?? 0, 'point')}</small>
              )}
              {onCatch && view.canCatch === player && (
                <button type="button" onClick={() => onCatch(player)}>
                  Catch {players[player]}!
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

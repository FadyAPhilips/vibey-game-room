import type { Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import { SPECTATOR } from '@vibey/engine';
import type { ReactNode } from 'react';
import { colorOf } from './art.tsx';
import type { View } from './index.ts';
import type { LogEntry } from './log.ts';
import { countCards } from './robber.ts';
import { Mark } from './TradePanel.tsx';

const ICONS = {
  crown: 'M1.5 7.800h7M1.500 6.500 1 2.500l2.500 2L5 1.800l1.500 2.700L9 2.500l-.5 4z',
  points:
    'M3 1.5h4v3a2 2 0 0 1-4 0zM3 2.2H1.5c0 1.6.6 2.3 1.7 2.4M7 2.2h1.5c0 1.6-.6 2.3-1.7 2.4M5 6.5v1.5M3.3 8.5h3.4',
  cards: 'M1.5 3h4v5.5h-4zM4 3V1.5h4.5V7H5.5',
  development:
    'M2.2 1.2h5.6v7.6H2.2zM5 3l.6 1.4 1.4.1-1.1 1 .4 1.5L5 6.2l-1.3.8.4-1.5-1.1-1 1.4-.1z',
  knights: 'M8.5 1.5 4 6M2.5 5l2.5 2.5M3.2 6.8 1.5 8.5M8.5 1.5 8 3.5 4.7 6.7',
  tokens: 'M5 1.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6M5 3v4M3 5h4',
  road: 'M3.5 1.5 1.5 8.5M6.5 1.5l2 7M5 2v1.2M5 4.5v1.2M5 7v1.5',
};

/** Everyone's scores in turn order, starting with this player, or the first one for spectators. */
export function PlayerCards({
  view,
  seat,
  players,
  pictures,
  freshRoll,
  onBlock,
}: {
  view: View;
  seat: number;
  players: string[];
  pictures: Picture[];
  /** A roll that just happened, to show what everyone got. */
  freshRoll: (LogEntry & { type: 'roll' }) | null;
  /** Stops or allows trades with someone. Missing while this player can't. */
  onBlock: ((other: number, isBlocked: boolean) => void) | undefined;
}) {
  const order = view.players.map((_, i) => (Math.max(seat, 0) + i) % view.players.length);
  return (
    <ul aria-label="Players" className="sfb-players">
      {order.map((player) => {
        const stats = view.players[player];
        if (!stats) return null;
        const gains = freshRoll?.gains[player];
        const gain = gains ? countCards(gains) : 0;
        const isBlocked = view.blocked.includes(player);
        const face = (
          <Avatar
            picture={pictures[player] ?? 'sheep'}
            color={colorOf(player)}
            className="sfb-avatar"
          />
        );
        const hasRoad = view.longestRoad === player;
        const hasArmy = view.largestArmy === player;
        return (
          <li key={player} className={player === view.turn ? 'sfb-turn' : undefined}>
            <div className="sfb-name">
              {player === seat || seat === SPECTATOR ? (
                face
              ) : (
                <button
                  type="button"
                  className="sfb-block"
                  aria-label={`Block trades with ${players[player]}`}
                  title={
                    isBlocked
                      ? `Allow trades with ${players[player]} again`
                      : `Block trades with ${players[player]}`
                  }
                  aria-pressed={isBlocked}
                  aria-disabled={!onBlock}
                  onClick={() => onBlock?.(player, !isBlocked)}
                >
                  {face}
                  {isBlocked && <Mark name="blocked" />}
                </button>
              )}
              <strong>
                {players[player]}
                {player === seat && <span className="sfb-you"> (you)</span>}
              </strong>
              {view.king === player && (
                <Stat
                  icon="crown"
                  label="King of the hill: wins with a clear lead at their next turn"
                  isHeld
                >
                  {null}
                </Stat>
              )}
              <Stat
                icon="points"
                label={
                  stats.points > stats.shownPoints
                    ? `Victory points (others see ${stats.shownPoints})`
                    : 'Victory points'
                }
              >
                {stats.points}
                {stats.points > stats.shownPoints && `(${stats.shownPoints})`}/{view.target}
              </Stat>
            </div>
            <div className="sfb-stats">
              <Stat
                key={gain ? freshRoll?.id : 'cards'}
                icon="cards"
                label="Resource cards"
                gain={gain}
              >
                {stats.cards}
              </Stat>
              <Stat icon="development" label="Development cards">
                {stats.developmentCards}
              </Stat>
              <Stat
                icon="knights"
                label={hasArmy ? 'Knights played: largest army, 2 points' : 'Knights played'}
                isHeld={hasArmy}
              >
                {stats.knights}
              </Stat>
              <Stat
                icon="road"
                label={hasRoad ? 'Road length: longest road, 2 points' : 'Road length'}
                isHeld={hasRoad}
              >
                {stats.roadLength}
              </Stat>
              {view.rules?.catchUp && (
                <Stat icon="tokens" label="Catch-up tokens">
                  {view.tokens?.[player] ?? 0}
                </Stat>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({
  icon,
  label,
  isHeld = false,
  gain = 0,
  children,
}: {
  icon: keyof typeof ICONS;
  label: string;
  /** Holding an award is worth points, so it stands out. */
  isHeld?: boolean;
  /** How much it just went up. */
  gain?: number;
  children: ReactNode;
}) {
  return (
    <span
      title={label}
      className={isHeld ? 'sfb-stat sfb-award' : 'sfb-stat'}
      data-gain={gain > 0 ? `+${gain}` : undefined}
    >
      <svg viewBox="0 0 10 10" aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
      <span className="sfb-words">{label}: </span>
      {children}
    </span>
  );
}

import type { Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import { SPECTATOR } from '@vibey/engine';
import type { ReactNode } from 'react';
import { colorOf, inkOf } from './art.tsx';
import type { View } from './index.ts';
import type { LogEntry } from './log.ts';
import { countCards } from './robber.ts';
import { type Sign, SignIcon } from './signs.tsx';
import { Mark } from './TradePanel.tsx';
import { ordinal } from './VotePanel.tsx';

/** Everyone's scores in turn order, starting with this player, or the first one for spectators. */
export function PlayerCards({
  view,
  seat,
  players,
  pictures,
  freshRoll,
  onBlock,
  lit,
}: {
  view: View;
  seat: number;
  players: string[];
  pictures: Picture[];
  /** A roll that just happened, to show what everyone got. */
  freshRoll: (LogEntry & { type: 'roll' }) | null;
  /** Who something just happened to. */
  lit: number | null;
  /** Stops or allows trades with someone. Missing while this player can't. */
  onBlock: ((other: number, isBlocked: boolean) => void) | undefined;
}) {
  const turns = view.order ?? view.players.map((_, player) => player);
  const start = Math.max(turns.indexOf(seat), 0);
  const order = [...turns.slice(start), ...turns.slice(0, start)];
  /** Before the first roll it matters who plays when. */
  const showsOrder = ['voting', 'placing', 'moving'].includes(view.phase.name);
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
          <li
            key={player}
            data-seat={player}
            className={`${player === view.turn ? 'sfb-turn' : ''} ${player === lit ? 'sfb-lit' : ''}`}
            style={{ background: colorOf(player), color: inkOf(player) }}
          >
            {player === view.turn && (
              <span className="sfb-turn-sign" title="Whose turn it is">
                <SignIcon name="dice" />
              </span>
            )}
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
                {showsOrder && (
                  <>
                    <span className="sfb-nth" title={`Plays ${ordinal(turns.indexOf(player))}`}>
                      {turns.indexOf(player) + 1}
                    </span>{' '}
                  </>
                )}
                <span>
                  {players[player]}
                  {player === seat && <span className="sfb-you"> (you)</span>}
                </span>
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
  icon: Sign;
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
      <SignIcon name={icon} />
      <span className="sfb-words">{label}: </span>
      {children}
    </span>
  );
}

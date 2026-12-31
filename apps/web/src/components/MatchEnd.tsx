import { Avatar } from '@vibey/avatars/ui';
import { summaries } from '@vibey/catalog/ui';
import { type GameInfo, SPECTATOR } from '@vibey/engine';
import type { MatchView } from '@vibey/protocol';
import { useEffect, useRef } from 'react';
import { GAME_OVER, playSound, WON } from '../sound.ts';
import { CopyPlayed } from './CopyPlayed.tsx';
import { statusOf } from './Match.tsx';

/** Long enough to see the last move first. */
const DELAY_MS = 900;
const CONFETTI = Array.from({ length: 36 }, (_, i) => i);

/** Who won, on top of the board. */
export function MatchEnd({
  gameId,
  match,
  game,
  onAgain,
  onClose,
}: {
  gameId: string;
  match: MatchView;
  game: GameInfo | undefined;
  onAgain: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { players, seat, winners, scores } = match;
  const Summary = summaries[gameId];
  const isWinner = winners?.includes(seat) ?? false;

  useEffect(() => {
    const timer = setTimeout(() => {
      dialog.current?.showModal();
      playSound(isWinner ? WON : GAME_OVER);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [isWinner]);

  const isFirst = (player: number) => (winners?.includes(player) ? 1 : 0);
  const better = game?.lowestScoreWins ? -1 : 1;
  const order = players
    .map((_, player) => player)
    .sort((a, b) => isFirst(b) - isFirst(a) || better * ((scores?.[b] ?? 0) - (scores?.[a] ?? 0)));
  return (
    <dialog ref={dialog} className="match-end" aria-labelledby="match-end" onClose={onClose}>
      {winners && winners.length > 0 && (
        <div className="confetti" aria-hidden="true">
          {CONFETTI.map((i) => (
            <span
              key={i}
              style={{
                left: `${(i * 37) % 100}%`,
                background: `hsl(${(i * 67) % 360} 85% 60%)`,
                animationDelay: `${(i % 9) * 0.13}s`,
              }}
            />
          ))}
        </div>
      )}
      <h2 id="match-end">{statusOf(match)}</h2>
      {winners && (
        <ol className="rows">
          {order.map((player) => (
            <li key={players[player]?.id}>
              <span>
                <Avatar picture={players[player]?.picture ?? 'sheep'} />
                {isFirst(player) ? '🏆 ' : ''}
                {players[player]?.name}
                {player === seat && ' (you)'}
              </span>
              {scores && (
                <strong>
                  {scores[player]} {scores[player] === 1 ? 'point' : 'points'}
                </strong>
              )}
            </li>
          ))}
        </ol>
      )}
      {winners && Summary && (
        <Summary view={match.view} players={players.map(({ name }) => name)} />
      )}
      <div className="actions">
        <button type="button" onClick={onAgain}>
          Play again
        </button>
        <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
          Look at the board
        </button>
        {game?.creations && seat !== SPECTATOR && (
          <CopyPlayed game={game} matchId={match.id} endedAt={undefined} />
        )}
      </div>
    </dialog>
  );
}

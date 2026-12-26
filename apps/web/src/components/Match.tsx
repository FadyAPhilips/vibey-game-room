import { boards } from '@vibey/catalog/ui';
import type { MatchView } from '@vibey/protocol';

export function Match({
  gameId,
  match,
  disabled,
  play,
}: {
  gameId: string;
  match: MatchView;
  disabled: boolean;
  play: (move: unknown) => void;
}) {
  const Board = boards[gameId];
  if (!Board) return <p role="alert">This game has no board yet.</p>;
  return (
    <section className="match">
      <h2 role="status">{statusOf(match)}</h2>
      <Board
        view={match.view}
        seat={match.seat}
        players={match.players.map((player) => player.name)}
        canAct={!disabled && match.active.includes(match.seat)}
        play={play}
      />
    </section>
  );
}

function statusOf({ players, seat, active, winners, leftBy, paused, ended }: MatchView) {
  const nameAll = (seats: number[]) => seats.map((s) => players[s]?.name).join(', ');
  if (leftBy) return `Match ended: ${leftBy} left`;
  if (paused) return 'Game paused';
  if (winners?.length === 0) return "It's a draw";
  if (winners?.includes(seat)) return winners.length > 1 ? 'You share the win!' : 'You won!';
  if (winners) return `${nameAll(winners)} won`;
  if (ended) return 'Match ended early';
  // Several players can act at once, for example to answer a trade.
  if (active.includes(seat) && active.length > 1) return 'You can act now';
  return active.includes(seat) ? 'Your turn' : `Waiting for ${nameAll(active)}`;
}

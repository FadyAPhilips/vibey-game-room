import { boards } from '@vibey/catalog/ui';
import type { BoardChat } from '@vibey/engine';
import type { MatchView } from '@vibey/protocol';
import { playSound } from '../sound.ts';

export function Match({
  gameId,
  match,
  disabled,
  showLog,
  chat,
  play,
}: {
  gameId: string;
  match: MatchView;
  disabled: boolean;
  showLog: boolean;
  chat: BoardChat;
  play: (move: unknown) => void;
}) {
  const Board = boards[gameId];
  if (!Board) return <p role="alert">This game has no board yet.</p>;
  return (
    <Board
      view={match.view}
      seat={match.seat}
      players={match.players.map((player) => player.name)}
      pictures={match.players.map((player) => player.picture)}
      status={statusOf(match)}
      showLog={showLog}
      chat={chat}
      canAct={!disabled && match.active.includes(match.seat)}
      play={play}
      playSound={playSound}
    />
  );
}

export function statusOf({ players, seat, turn, winners, leftBy, paused, ended }: MatchView) {
  const nameAll = (seats: number[]) => seats.map((s) => players[s]?.name).join(', ');
  if (leftBy) return `Match ended: ${leftBy} left`;
  if (paused) return 'Game paused';
  if (winners?.length === 0) return "It's a draw";
  if (winners?.includes(seat)) return winners.length > 1 ? 'You share the win!' : 'You won!';
  if (winners) return `${nameAll(winners)} won`;
  if (ended) return 'Match ended early';
  // Several players can act at once, for example to answer a trade.
  if (turn.includes(seat) && turn.length > 1) return 'You can act now';
  return turn.includes(seat) ? 'Your turn' : `Waiting for ${nameAll(turn)}`;
}

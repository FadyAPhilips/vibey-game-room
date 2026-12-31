import { boards, logs } from '@vibey/catalog/ui';
import type { BoardChat } from '@vibey/engine';
import { GameLog } from '@vibey/game-log';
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
  const { view, seat } = match;
  const players = match.players.map((player) => player.name);
  const board = (
    <Board
      view={view}
      seat={seat}
      players={players}
      pictures={match.players.map((player) => player.picture)}
      status={statusOf(match)}
      showLog={showLog}
      chat={chat}
      canAct={!disabled && match.active.includes(seat)}
      play={play}
      playSound={playSound}
    />
  );
  const linesOf = logs[gameId];
  if (!linesOf) return board;
  const nameFor = (player: number) => (player === seat ? 'You' : (players[player] ?? 'Someone'));
  return (
    <div className="with-log">
      {showLog && (
        <GameLog
          lines={linesOf(view, nameFor)}
          chat={chat}
          tag={(player) => <strong>{nameFor(player)}:</strong>}
        />
      )}
      {board}
    </div>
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

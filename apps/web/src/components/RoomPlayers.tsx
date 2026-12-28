import { Avatar } from '@vibey/avatars/ui';
import type { RoomView } from '@vibey/protocol';
import { Link, useNavigate } from 'react-router';
import { rooms } from '../api.ts';
import { findGame } from '../games.ts';
import { FriendButton } from './FriendButton.tsx';
import { PicturePicker } from './PicturePicker.tsx';

/** Who is in the room, and what the host and players can change about it. */
export function RoomPlayers({
  room,
  userId,
  busy,
  run,
}: {
  room: RoomView;
  userId: string;
  busy: boolean;
  run: (action: () => Promise<unknown>) => void;
}) {
  const navigate = useNavigate();
  const { code } = room;
  const isHost = room.hostId === userId;
  // During a match, everyone in the room is still playing it.
  const game = findGame(room.gameId);
  const carriesOn = game?.leave !== undefined && room.players.length > 2;
  return (
    <>
      <ul className="rows">
        {room.players.map((player) => (
          <li key={player.id}>
            <span>
              <Avatar picture={player.picture} />
              {/* In a new tab, so that they stay in the room. */}
              <Link to={`/players/${player.id}`} target="_blank">
                {player.name}
              </Link>
              {player.id === userId && ' (you)'}
              {player.id === room.hostId && <strong> · Host</strong>}
            </span>
            {player.id === userId && <PicturePicker current={player.picture} />}
            <FriendButton person={player} />
            {!room.playing && player.id !== room.hostId && (
              <span className={player.ready ? 'readiness ready' : 'readiness'}>
                {player.ready ? '✓ Ready' : 'Not ready'}
              </span>
            )}
            <small>{player.online ? 'Here' : 'Away'}</small>
            {isHost && player.id !== userId && (
              <>
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Make ${player.name} host`}
                  disabled={busy}
                  onClick={() => run(() => rooms.makeHost(code, player.id))}
                >
                  Make host
                </button>
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Remove ${player.name}`}
                  disabled={busy}
                  onClick={() => {
                    const ending = !room.playing
                      ? ''
                      : carriesOn
                        ? ' The match carries on without them.'
                        : ' This ends the match.';
                    if (
                      window.confirm(
                        `Remove ${player.name}? They won't be able to rejoin.${ending}`,
                      )
                    ) {
                      run(() => rooms.removePlayer(code, player.id));
                    }
                  }}
                >
                  Remove
                </button>
              </>
            )}
          </li>
        ))}
      </ul>

      {isHost ? (
        <label className="check">
          <input
            type="checkbox"
            checked={room.isPublic}
            disabled={busy}
            onChange={(event) => run(() => rooms.setPublic(code, event.target.checked))}
          />
          Public: anyone can find and join it
        </label>
      ) : (
        <p>{room.isPublic ? 'Public room' : 'Private room: only people with the link can join'}</p>
      )}
      {game?.spectators && isHost && (
        <label className="check">
          <input
            type="checkbox"
            checked={room.allowSpectators}
            disabled={busy}
            onChange={(event) => run(() => rooms.setSpectators(code, event.target.checked))}
          />
          People with the link can watch
        </label>
      )}
      {game?.spectators && !isHost && room.allowSpectators && (
        <p>People with the link can watch, without seeing anyone's cards.</p>
      )}

      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={() => {
          if (
            room.playing &&
            !window.confirm(
              carriesOn
                ? "Leave the room? The others carry on, and you can't return to this match."
                : 'Leave the room? This ends the match for everyone.',
            )
          ) {
            return;
          }
          run(async () => {
            await rooms.leave(code);
            navigate(`/games/${room.gameId}`);
          });
        }}
      >
        Leave room
      </button>
      {isHost && (
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={() => {
            const ending = room.playing ? ' This ends the match.' : '';
            if (!window.confirm(`Close the room for everyone?${ending} It can't be reopened.`))
              return;
            run(async () => {
              await rooms.close(code);
              navigate(`/games/${room.gameId}`);
            });
          }}
        >
          Close room
        </button>
      )}
    </>
  );
}

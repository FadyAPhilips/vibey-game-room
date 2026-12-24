import type { ClientToServer, RoomView, ServerToClient } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { io, type Socket } from 'socket.io-client';
import { messageFrom, rooms } from '../api.ts';
import { findGame } from '../games.ts';

export function Room({ userId }: { userId: string }) {
  const { code = '' } = useParams();
  return <RoomLoader key={code} code={code} userId={userId} />;
}

/** Shows an invitation to visitors, and the live room to players who have joined. */
function RoomLoader({ code, userId }: { code: string; userId: string }) {
  const [room, setRoom] = useState<RoomView>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    rooms.get(code).then(
      (loaded) => current && setRoom(loaded),
      (cause) => current && setError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  async function join() {
    setBusy(true);
    setError('');
    try {
      setRoom(await rooms.join(code));
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  if (!room) {
    return error ? (
      <>
        <p role="alert">{error}</p>
        <Link to="/">← All games</Link>
      </>
    ) : (
      <p>Loading…</p>
    );
  }
  if (room.players.some((player) => player.id === userId)) {
    return <JoinedRoom initial={room} userId={userId} />;
  }

  const host = room.players.find((player) => player.id === room.hostId);
  const isFull = room.players.length >= room.maxPlayers;
  return (
    <>
      <h1>{findGame(room.gameId)?.name}</h1>
      <p>
        {host?.name} is hosting. {room.players.length} of {room.maxPlayers} players are in.
      </p>
      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={join} disabled={busy || isFull}>
        {isFull ? 'Room is full' : 'Join room'}
      </button>
    </>
  );
}

function JoinedRoom({ initial, userId }: { initial: RoomView; userId: string }) {
  const navigate = useNavigate();
  const [room, setRoom] = useState(initial);
  const [connected, setConnected] = useState(false);
  const [isOut, setIsOut] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const { code } = initial;

  useEffect(() => {
    const socket: Socket<ServerToClient, ClientToServer> = io({
      forceNew: true,
      transports: ['websocket'],
    });
    // Also runs after a reconnection, which brings the room up to date again.
    socket.on('connect', () => {
      socket.emit('watch', code, (ok) => {
        setConnected(ok);
        if (!ok) setIsOut(true);
      });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('room', setRoom);
    socket.on('removed', () => setIsOut(true));
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, [code]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  if (isOut) {
    return (
      <>
        <h1>You're no longer in this room</h1>
        <Link to="/">← All games</Link>
      </>
    );
  }

  const isHost = room.hostId === userId;
  const link = `${window.location.origin}/rooms/${code}`;

  return (
    <>
      <Link to={`/games/${room.gameId}`}>← Game menu</Link>
      <h1>{findGame(room.gameId)?.name} room</h1>
      {!connected && <p role="status">Connecting…</p>}
      {error && <p role="alert">{error}</p>}

      <section className="actions">
        <label className="invite">
          Invite link
          <input readOnly value={link} onFocus={(event) => event.target.select()} />
        </label>
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(link).then(
              () => setCopied(true),
              () => setError('Could not copy. Select the link and copy it yourself.'),
            )
          }
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </section>

      <h2>
        Players ({room.players.length} of {room.maxPlayers})
      </h2>
      <ul className="rows">
        {room.players.map((player) => (
          <li key={player.id}>
            <span>
              {player.name}
              {player.id === userId && ' (you)'}
              {player.id === room.hostId && <strong> · Host</strong>}
            </span>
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
                    if (window.confirm(`Remove ${player.name}? They won't be able to rejoin.`)) {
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

      <p className="empty">Starting a match isn't built yet.</p>
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await rooms.leave(code);
            navigate(`/games/${room.gameId}`);
          })
        }
      >
        Leave room
      </button>
    </>
  );
}

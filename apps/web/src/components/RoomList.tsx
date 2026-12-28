import type { RoomView } from '@vibey/protocol';
import { Link } from 'react-router';
import { findGame } from '../games.ts';

/** The player's own rooms, with paused games first so they are easy to come back to. */
export function MyRooms({ rooms }: { rooms: RoomView[] }) {
  const paused = rooms.filter((room) => room.paused);
  const others = rooms.filter((room) => !room.paused);
  return (
    <>
      {paused.length > 0 && (
        <section>
          <h2>Paused games</h2>
          <p>They are kept for 30 days after someone last opens them.</p>
          <RoomList rooms={paused} />
        </section>
      )}
      {others.length > 0 && (
        <section>
          <h2>Your rooms</h2>
          <RoomList rooms={others} />
        </section>
      )}
    </>
  );
}

export function RoomList({ rooms, action = 'Open' }: { rooms: RoomView[]; action?: string }) {
  return (
    <ul className="rows">
      {rooms.map((room) => (
        <li key={room.code}>
          <span>
            <strong>{findGame(room.gameId)?.name ?? room.gameId}</strong> with{' '}
            {room.players.map((player) => player.name).join(', ')}
          </span>
          <small>
            {room.paused
              ? 'Paused'
              : room.playing
                ? 'Playing now'
                : `${room.players.length} of ${room.maxPlayers} players`}
          </small>
          <Link to={`/rooms/${room.code}`} className="button">
            {action}
          </Link>
        </li>
      ))}
    </ul>
  );
}

import type { RoomView } from '@vibey/protocol';
import { Link } from 'react-router';
import { findGame } from '../games.ts';

export function RoomList({ rooms }: { rooms: RoomView[] }) {
  return (
    <ul className="rows">
      {rooms.map((room) => (
        <li key={room.code}>
          <span>
            <strong>{findGame(room.gameId)?.name ?? room.gameId}</strong> with{' '}
            {room.players.map((player) => player.name).join(', ')}
          </span>
          <small>
            {room.playing ? 'Playing now' : `${room.players.length} of ${room.maxPlayers} players`}
          </small>
          <Link to={`/rooms/${room.code}`} className="button">
            Open
          </Link>
        </li>
      ))}
    </ul>
  );
}

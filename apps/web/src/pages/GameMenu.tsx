import type { GameInfo } from '@vibey/engine';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { messageFrom, rooms } from '../api.ts';
import { MyRooms, RoomList } from '../components/RoomList.tsx';
import { useRoomLists } from '../components/useRoomLists.ts';
import { findGame, playerCount } from '../games.ts';
import { shelvesOf } from '../shelf.tsx';

export function GameMenu() {
  const game = findGame(useParams().gameId);
  return game ? <Menu key={game.id} game={game} /> : <p>We don't have that game.</p>;
}

function Menu({ game }: { game: GameInfo }) {
  const navigate = useNavigate();
  const { lists, error, refresh } = useRoomLists(game.id);
  const [isPublic, setIsPublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [createError, setCreateError] = useState('');

  async function create() {
    setBusy(true);
    setCreateError('');
    try {
      const room = await rooms.create(game.id, isPublic);
      navigate(`/rooms/${room.code}`);
    } catch (cause) {
      setCreateError(messageFrom(cause));
      setBusy(false);
    }
  }

  return (
    <>
      <Link to="/">← All games</Link>
      <h1>{game.name}</h1>
      <p>
        {game.description} {playerCount(game)}.
      </p>

      <section className="actions">
        <button type="button" onClick={create} disabled={busy}>
          Create a room
        </button>
        <label className="check">
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(event) => setIsPublic(event.target.checked)}
          />
          Public: anyone can find and join it
        </label>
        {shelvesOf(game).map(({ path, noun }) => (
          <Link key={path} to={path} className="button">
            My {noun}s
          </Link>
        ))}
      </section>
      {createError && <p role="alert">{createError}</p>}
      {error && <p role="alert">{error}</p>}

      {lists && <MyRooms rooms={lists.mine} />}

      <section>
        <div className="heading">
          <h2>Public rooms</h2>
          <button type="button" className="quiet" onClick={refresh}>
            Refresh
          </button>
        </div>
        {lists && lists.open.length > 0 && <RoomList rooms={lists.open} />}
        {lists?.open.length === 0 && <p className="empty">No public rooms are open right now.</p>}
      </section>

      {lists && lists.watchable.length > 0 && (
        <section>
          <h2>Matches to watch</h2>
          <RoomList rooms={lists.watchable} action="See" />
        </section>
      )}
    </>
  );
}

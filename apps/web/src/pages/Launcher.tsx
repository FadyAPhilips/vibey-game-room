import { games } from '@vibey/catalog';
import { covers } from '@vibey/catalog/covers';
import { Link } from 'react-router';
import { version } from '../changelog.ts';
import { MyRooms } from '../components/RoomList.tsx';
import { useRoomLists } from '../components/useRoomLists.ts';
import { playerCount } from '../games.ts';

export function Launcher() {
  const { lists, error } = useRoomLists();
  return (
    <>
      <h1>Pick a game</h1>
      <ul className="games">
        {games.map((game) => {
          const Cover = covers[game.id];
          return (
            <li key={game.id}>
              <Link to={`/games/${game.id}`} className="tile">
                {Cover && <Cover />}
                <h2>{game.name}</h2>
                <p>{game.description}</p>
                <small>{playerCount(game)}</small>
              </Link>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert">{error}</p>}
      {lists && <MyRooms rooms={lists.mine} />}
      <footer className="version-line">
        Version {version} · <Link to="/changelog">Changelog</Link>
      </footer>
    </>
  );
}

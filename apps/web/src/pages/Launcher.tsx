import { Link } from 'react-router';
import { games, playerCount } from '../games.ts';

export function Launcher() {
  return (
    <>
      <h1>Pick a game</h1>
      <ul className="games">
        {games.map((game) => (
          <li key={game.id}>
            <Link to={`/games/${game.id}`} className="tile">
              <h2>{game.name}</h2>
              <p>{game.description}</p>
              <small>{playerCount(game)}</small>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

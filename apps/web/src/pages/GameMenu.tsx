import { Link, useParams } from 'react-router';
import { games, playerCount } from '../games.ts';

export function GameMenu() {
  const { gameId } = useParams();
  const game = games.find((g) => g.id === gameId);
  if (!game) return <p>We don't have that game.</p>;

  return (
    <>
      <Link to="/">← All games</Link>
      <h1>{game.name}</h1>
      <p>{game.description}</p>
      <p>{playerCount(game)}</p>
      <p className="empty">
        Online rooms and paused games will appear here. They aren't built yet.
      </p>
    </>
  );
}

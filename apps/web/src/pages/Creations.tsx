import type { CreationKind, GameInfo } from '@vibey/engine';
import type { Creation } from '@vibey/protocol';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { creations, messageFrom } from '../api.ts';
import { useCreations } from '../components/useCreations.ts';
import { findGame } from '../games.ts';

/** Everything the player has made for a game, such as their maps. */
export function Creations() {
  const game = findGame(useParams().gameId);
  return game?.creations ? (
    <List key={game.id} game={game} kind={game.creations} />
  ) : (
    <p>Page not found.</p>
  );
}

/** The server allows 40 characters. */
const LONGEST_NAME = 40;

/** "Lake copy", then "Lake copy 2" and so on. */
function nameForCopy(name: string, list: Creation[]) {
  for (let i = 1; ; i++) {
    const ending = i === 1 ? ' copy' : ` copy ${i}`;
    const copy = name.slice(0, LONGEST_NAME - ending.length).trimEnd() + ending;
    if (!list.some((other) => other.name === copy)) return copy;
  }
}

function List({ game, kind }: { game: GameInfo; kind: CreationKind }) {
  const { list, error, refresh } = useCreations(game.id, true);
  const [busy, setBusy] = useState(false);
  const [changeError, setChangeError] = useState('');

  async function change(request: () => Promise<unknown>) {
    setBusy(true);
    setChangeError('');
    try {
      await request();
      await refresh();
    } catch (cause) {
      setChangeError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  const copy = ({ name, data }: Creation) =>
    change(() => creations.create(game.id, nameForCopy(name, list ?? []), data));

  function remove({ id, name }: Creation) {
    if (!window.confirm(`Delete "${name}"? This can't be undone.`)) return;
    change(() => creations.remove(id));
  }

  return (
    <>
      <Link to={`/games/${game.id}`}>← {game.name}</Link>
      <div className="heading">
        <h1>My {kind.name}s</h1>
        <Link to="new" className="button">
          New {kind.name}
        </Link>
      </div>
      {(changeError || error) && <p role="alert">{changeError || error}</p>}
      {list?.length === 0 && (
        <p className="empty">
          You haven't made any yet. Once you have, you can choose yours when you host a room.
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="rows">
          {list.map((creation) => (
            <li key={creation.id}>
              <strong>{creation.name}</strong>
              <small>
                {kind.problems(creation.data).length > 0 ? 'Not finished' : 'Ready to play'}
              </small>
              <button
                type="button"
                className="quiet"
                aria-label={`Copy ${creation.name}`}
                disabled={busy}
                onClick={() => copy(creation)}
              >
                Copy
              </button>
              <button
                type="button"
                className="quiet"
                aria-label={`Delete ${creation.name}`}
                disabled={busy}
                onClick={() => remove(creation)}
              >
                Delete
              </button>
              <Link to={creation.id} className="button" aria-label={`Edit ${creation.name}`}>
                Edit
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ShareLink } from '../components/ShareLink.tsx';
import { useAction } from '../components/useAction.ts';
import { useSaved } from '../components/useSaved.ts';
import { findGame } from '../games.ts';
import { type Item, madeShelf, type Shelf, savedShelf } from '../shelf.tsx';

/** The shelf that the address is about: maps, or whatever was saved for one option. */
export function useShelf() {
  const { gameId, optionId } = useParams();
  const game = findGame(gameId);
  const shelf = useMemo(
    () => game && (optionId === undefined ? madeShelf(game) : savedShelf(game, optionId)),
    [game, optionId],
  );
  return game && shelf && { game, shelf };
}

/** Everything the player has made or saved for a game, such as their maps or decks. */
export function Creations() {
  const found = useShelf();
  if (!found) return <p>Page not found.</p>;
  const { game, shelf } = found;
  return (
    <>
      <Link to={`/games/${game.id}`}>← {game.name}</Link>
      <List key={shelf.path} shelf={shelf} />
    </>
  );
}

/** The server allows 40 characters. */
const LONGEST_NAME = 40;

/** "Lake copy", then "Lake copy 2" and so on. */
function nameForCopy(name: string, list: Item[]) {
  for (let i = 1; ; i++) {
    const ending = i === 1 ? ' copy' : ` copy ${i}`;
    const copy = name.slice(0, LONGEST_NAME - ending.length).trimEnd() + ending;
    if (!list.some((other) => other.name === copy)) return copy;
  }
}

function List({ shelf }: { shelf: Shelf }) {
  const { noun, isFinished } = shelf;
  const { list, error, refresh } = useSaved(shelf.list);
  const { busy, error: changeError, run } = useAction();
  const [sharedId, setSharedId] = useState<string>();
  const change = (request: () => Promise<unknown>) =>
    run(async () => {
      await request();
      await refresh();
    });

  const copy = ({ name, data }: Item) =>
    change(() => shelf.create(nameForCopy(name, list ?? []), data));

  function remove({ id, name }: Item) {
    if (!window.confirm(`Delete "${name}"? This can't be undone.`)) return;
    change(() => shelf.remove(id));
  }

  return (
    <>
      <div className="heading">
        <h1>My {noun}s</h1>
        <Link to="new" className="button">
          New {noun}
        </Link>
      </div>
      {(changeError || error) && <p role="alert">{changeError || error}</p>}
      {list?.length === 0 && (
        <p className="empty">
          You haven't made any yet. Once you have, you can choose yours when you host a room.
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="rows shelf">
          {list.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong>
              {isFinished && (
                <small>{isFinished(item.data) ? 'Ready to play' : 'Not finished'}</small>
              )}
              <button
                type="button"
                className="quiet"
                aria-label={`Share ${item.name}`}
                aria-expanded={sharedId === item.id}
                onClick={() => setSharedId(sharedId === item.id ? undefined : item.id)}
              >
                Share
              </button>
              <button
                type="button"
                className="quiet"
                aria-label={`Copy ${item.name}`}
                disabled={busy}
                onClick={() => copy(item)}
              >
                Copy
              </button>
              <button
                type="button"
                className="quiet"
                aria-label={`Delete ${item.name}`}
                disabled={busy}
                onClick={() => remove(item)}
              >
                Delete
              </button>
              <Link to={item.id} className="button" aria-label={`Edit ${item.name}`}>
                Edit
              </Link>
              {sharedId === item.id && (
                <ShareLink shelf={shelf} item={item} onStop={() => setSharedId(undefined)} />
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

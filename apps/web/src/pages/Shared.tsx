import type { Shared as SharedView } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { messageFrom, shares } from '../api.ts';
import { useAction } from '../components/useAction.ts';
import { findGame } from '../games.ts';
import { madeShelf, savedShelf } from '../shelf.tsx';

/** Where the link to someone's map or deck leads. */
export function Shared() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const [shared, setShared] = useState<SharedView>();
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let current = true;
    shares.open(code).then(
      (found) => current && setShared(found),
      (cause) => current && setLoadError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  if (loadError) return <p role="alert">{loadError}</p>;
  if (!shared) return <p>Loading…</p>;
  const { gameId, optionId, name, by, mine } = shared;
  const game = findGame(gameId);
  const shelf = game && (optionId === null ? madeShelf(game) : savedShelf(game, optionId));
  if (!game || !shelf) return <p>Page not found.</p>;
  return (
    <>
      <Link to={`/games/${game.id}`}>← {game.name}</Link>
      <div className="heading">
        <h1>{mine ? `Your ${shelf.noun}` : `A ${shelf.noun} from ${by}`}</h1>
        {mine ? (
          <Link to={`${shelf.path}/${mine}`} className="button">
            Edit
          </Link>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              run(async () => navigate(`${shelf.path}/${(await shares.copy(code)).id}`))
            }
          >
            Save to my {shelf.noun}s
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        {mine
          ? `This is your own ${shelf.noun}. Send the link to someone else.`
          : `${by} shared this ${shelf.noun} with you. Your copy is yours to change.`}
      </p>
      <section className="shared" aria-label={name}>
        {shelf.preview(shared) ?? (
          <p className="empty">{name} isn't finished yet, so there is nothing to show.</p>
        )}
      </section>
    </>
  );
}

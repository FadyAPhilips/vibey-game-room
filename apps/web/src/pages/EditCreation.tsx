import { editors } from '@vibey/catalog/ui';
import type { CreationKind, GameInfo } from '@vibey/engine';
import type { Creation } from '@vibey/protocol';
import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { creations, messageFrom } from '../api.ts';
import { findGame } from '../games.ts';

/** Makes something new for a game, or changes something the player made before. */
export function EditCreation() {
  const { gameId, id = '' } = useParams();
  const navigate = useNavigate();
  const game = findGame(gameId);
  const isNew = id === 'new';
  const [saved, setSaved] = useState<Creation>();
  const [error, setError] = useState('');
  const isLoaded = isNew || saved?.id === id;

  useEffect(() => {
    if (isLoaded) return;
    let current = true;
    creations.get(id).then(
      (loaded) => current && setSaved(loaded),
      (cause) => current && setError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [id, isLoaded]);

  if (!game?.creations) return <p>Page not found.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!isLoaded) return <p>Loading…</p>;
  return (
    <Editor
      game={game}
      kind={game.creations}
      saved={saved}
      onSaved={(creation) => {
        setSaved(creation);
        // So that refreshing the page opens it again, instead of a new one.
        if (isNew) navigate(`/games/${game.id}/creations/${creation.id}`, { replace: true });
      }}
    />
  );
}

function Editor({
  game,
  kind,
  saved,
  onSaved,
}: {
  game: GameInfo;
  kind: CreationKind;
  saved: Creation | undefined;
  onSaved: (creation: Creation) => void;
}) {
  const [name, setName] = useState(saved?.name ?? '');
  const [data, setData] = useState(saved?.data ?? kind.blank);
  const [isChanged, setIsChanged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isChanged) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    /** Links within the site don't reload the page, so the browser gives no warning. */
    const check = (event: MouseEvent) => {
      if (!(event.target instanceof Element && event.target.closest('a'))) return;
      if (window.confirm("Leave without saving? You'll lose your changes.")) return;
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('beforeunload', warn);
    document.addEventListener('click', check, true);
    return () => {
      window.removeEventListener('beforeunload', warn);
      document.removeEventListener('click', check, true);
    };
  }, [isChanged]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const creation = saved
        ? await creations.save(saved.id, name, data)
        : await creations.create(game.id, name, data);
      setIsChanged(false);
      onSaved(creation);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  const Board = editors[game.id];
  return (
    <>
      <Link to={`/games/${game.id}/creations`}>← My {kind.name}s</Link>
      <h1>{saved ? `Edit ${kind.name}` : `New ${kind.name}`}</h1>
      <form className="actions" onSubmit={save}>
        <label className="field">
          Name
          <input
            required
            maxLength={40}
            value={name}
            disabled={busy}
            onChange={(event) => {
              setName(event.target.value);
              setIsChanged(true);
            }}
          />
        </label>
        <button type="submit" disabled={busy || (saved !== undefined && !isChanged)}>
          Save
        </button>
        <p role="status">{isChanged ? 'Not saved yet' : saved ? 'Saved' : ''}</p>
      </form>
      {error && <p role="alert">{error}</p>}
      {Board && (
        <Board
          data={data}
          disabled={busy}
          onChange={(change) => {
            setData(change);
            setIsChanged(true);
          }}
        />
      )}
    </>
  );
}

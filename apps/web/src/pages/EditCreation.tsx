import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { messageFrom } from '../api.ts';
import type { Item, Shelf } from '../shelf.tsx';
import { useShelf } from './Creations.tsx';

/** Makes something new for a game, or changes something the player made or saved before. */
export function EditCreation() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const shelf = useShelf()?.shelf;
  const isNew = id === 'new';
  const [saved, setSaved] = useState<Item>();
  const [error, setError] = useState('');
  const isLoaded = isNew || saved?.id === id;

  useEffect(() => {
    if (isLoaded || !shelf) return;
    let current = true;
    shelf.get(id).then(
      (loaded) => current && setSaved(loaded),
      (cause) => current && setError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [id, isLoaded, shelf]);

  if (!shelf) return <p>Page not found.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!isLoaded) return <p>Loading…</p>;
  return (
    <Editor
      shelf={shelf}
      saved={saved}
      onSaved={(item) => {
        setSaved(item);
        // So that refreshing the page opens it again, instead of a new one.
        if (isNew) navigate(`${shelf.path}/${item.id}`, { replace: true });
      }}
    />
  );
}

function Editor({
  shelf,
  saved,
  onSaved,
}: {
  shelf: Shelf;
  saved: Item | undefined;
  onSaved: (item: Item) => void;
}) {
  const [name, setName] = useState(saved?.name ?? '');
  const [data, setData] = useState(saved?.data ?? shelf.blank);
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
      const item = saved ? await shelf.save(saved.id, name, data) : await shelf.create(name, data);
      setData(item.data);
      setIsChanged(false);
      onSaved(item);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Link to={shelf.path}>← My {shelf.noun}s</Link>
      <h1>{saved ? `Edit ${shelf.noun}` : `New ${shelf.noun}`}</h1>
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
      {shelf.editor({
        data,
        disabled: busy,
        onChange(change) {
          setData(change);
          setIsChanged(true);
        },
      })}
    </>
  );
}

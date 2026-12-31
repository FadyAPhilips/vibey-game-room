import { type FormEvent, useState } from 'react';
import { players } from '../api.ts';
import { auth } from '../auth.ts';
import { useAction } from './useAction.ts';

/** The player's own name, with a button to change it. */
export function NameEditor({ name, onSaved }: { name: string; onSaved: () => void }) {
  const { refetch } = auth.useSession();
  const { busy, error, run } = useAction();
  const [isEditing, setIsEditing] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const wanted = String(new FormData(event.currentTarget).get('name')).trim();
    run(async () => {
      if (wanted !== name) {
        await players.setName(wanted);
        await refetch();
        onSaved();
      }
      setIsEditing(false);
    });
  }

  if (!isEditing) {
    return (
      <div className="name">
        <h1>{name}</h1>
        <button type="button" className="quiet" onClick={() => setIsEditing(true)}>
          Change name
        </button>
      </div>
    );
  }
  return (
    <form className="name" onSubmit={save}>
      <label className="field">
        Display name
        <input
          name="name"
          required
          maxLength={30}
          pattern=".*\S.*"
          autoComplete="nickname"
          defaultValue={name}
          disabled={busy}
          // biome-ignore lint/a11y/noAutofocus: they just asked to type here
          autoFocus
        />
      </label>
      <button type="submit" disabled={busy}>
        Save
      </button>
      <button type="button" className="quiet" onClick={() => setIsEditing(false)}>
        Cancel
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

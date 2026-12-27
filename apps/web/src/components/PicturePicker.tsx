import { ANIMALS, type Animal } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import { useId, useRef, useState } from 'react';
import { messageFrom, players } from '../api.ts';
import { auth } from '../auth.ts';

/** A button that opens the pictures a player can choose from. */
export function PicturePicker({
  current,
  name,
}: {
  current: Animal;
  /** Shown with the picture, where nothing else says whose it is. */
  name?: string;
}) {
  const id = useId();
  const { refetch } = auth.useSession();
  const menu = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function choose(animal: Animal) {
    setBusy(true);
    setError('');
    try {
      await players.setPicture(animal);
      await refetch();
      menu.current?.hidePopover();
    } catch (failure) {
      setError(messageFrom(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="quiet picture"
        popoverTarget={id}
        aria-label={name && `${name}: change picture`}
      >
        {name && <Avatar animal={current} />}
        {name ?? 'Change picture'}
      </button>
      <div ref={menu} id={id} className="dropdown" popover="auto">
        <h2>Choose your picture</h2>
        {error && <p role="alert">{error}</p>}
        <div className="pictures">
          {ANIMALS.map((animal) => (
            <button
              key={animal}
              type="button"
              aria-pressed={animal === current}
              disabled={busy}
              onClick={() => choose(animal)}
            >
              <Avatar animal={animal} />
              {animal}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

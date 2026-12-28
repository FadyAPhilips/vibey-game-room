import { ANIMALS, isAnimal, type Picture } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import { useId, useRef, useState } from 'react';
import { messageFrom, players } from '../api.ts';
import { auth } from '../auth.ts';
import { shrinkPhoto } from '../photo.ts';

/** A button that opens the pictures a player can choose from. */
export function PicturePicker({ current }: { current: Picture }) {
  const id = useId();
  const { refetch } = auth.useSession();
  const menu = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(request: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await request();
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
      <button type="button" className="quiet" popoverTarget={id}>
        Change picture
      </button>
      <div ref={menu} id={id} className="dropdown" popover="auto">
        <h2>Choose your picture</h2>
        {error && <p role="alert">{error}</p>}
        <div className="upload">
          {!isAnimal(current) && <Avatar picture={current} />}
          <label className="button">
            {isAnimal(current) ? 'Upload a photo' : 'Upload another photo'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={(event) => {
                const input = event.target;
                const file = input.files?.[0];
                // So that choosing the same file again counts as a change.
                input.value = '';
                if (file) save(async () => players.setPhoto(await shrinkPhoto(file)));
              }}
            />
          </label>
          <small>We use the middle of it. Everyone you play with can see it.</small>
        </div>
        <h3>Or pick an animal</h3>
        <div className="pictures">
          {ANIMALS.map((animal) => (
            <button
              key={animal}
              type="button"
              aria-pressed={animal === current}
              disabled={busy}
              onClick={() => save(() => players.setPicture(animal))}
            >
              <Avatar picture={animal} />
              {animal}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

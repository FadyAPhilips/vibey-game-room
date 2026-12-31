import { useEffect, useState } from 'react';
import { messageFrom, shares } from '../api.ts';
import type { Item, Shelf } from '../shelf.tsx';
import { CopyLink } from './CopyLink.tsx';
import { useAction } from './useAction.ts';

/** The link to one of the player's own things. Opening this makes the link if there is none yet. */
export function ShareLink({
  shelf: { kind, noun },
  item: { id, name },
  onStop,
}: {
  shelf: Shelf;
  item: Item;
  onStop: () => void;
}) {
  const { busy, error, run } = useAction();
  const [code, setCode] = useState<string>();
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let current = true;
    shares.start(kind, id).then(
      (share) => current && setCode(share.code),
      (cause) => current && setLoadError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [kind, id]);

  return (
    <section className="share" aria-label={`Share ${name}`}>
      <small>
        Anyone with this link can see your {noun} and save a copy. They always see what you saved
        last.
      </small>
      {(error || loadError) && <p role="alert">{error || loadError}</p>}
      {code && (
        <div className="actions">
          <CopyLink label={`Link to ${name}`} link={`${window.location.origin}/shared/${code}`} />
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await shares.stop(kind, id);
                onStop();
              })
            }
          >
            Stop sharing
          </button>
        </div>
      )}
    </section>
  );
}

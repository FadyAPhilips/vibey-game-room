import { Avatar } from '@vibey/avatars/ui';
import type { Invitation } from '@vibey/protocol';
import { useNavigate } from 'react-router';
import { friends, rooms } from '../api.ts';
import { useFriends } from '../friends.tsx';
import { findGame } from '../games.ts';
import { useAction } from './useAction.ts';

/** Rooms that friends are asking the player to join, on top of any page. */
export function Invitations() {
  const { view } = useFriends();
  return (
    <section className="invitations" aria-label="Invitations" aria-live="polite">
      {view?.invitations.map((invitation) => (
        <Card key={invitation.code} {...invitation} />
      ))}
    </section>
  );
}

function Card({ code, gameId, from }: Invitation) {
  const navigate = useNavigate();
  const { refresh } = useFriends();
  const { busy, error, run } = useAction();
  return (
    <div>
      <p>
        <Avatar picture={from.picture} />
        <span>
          <strong>{from.name}</strong> invited you to play {findGame(gameId)?.name ?? 'a game'}.
        </span>
      </p>
      {error && <p role="alert">{error}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await rooms.join(code);
            await refresh();
            navigate(`/rooms/${code}`);
          })
        }
      >
        Join
      </button>
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={() =>
          run(async () => {
            await friends.dismiss(code);
            await refresh();
          })
        }
      >
        Not now
      </button>
    </div>
  );
}

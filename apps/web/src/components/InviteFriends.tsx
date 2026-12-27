import { Avatar } from '@vibey/avatars/ui';
import type { RoomView } from '@vibey/protocol';
import { useState } from 'react';
import { friends } from '../api.ts';
import { useFriends } from '../friends.tsx';
import { useAction } from './useAction.ts';

/** The friends who aren't in this room yet. */
export function InviteFriends({ room }: { room: RoomView }) {
  const { view } = useFriends();
  const { busy, error, run } = useAction();
  const [invited, setInvited] = useState<string[]>([]);
  const others = view?.friends.filter(({ id }) => !room.players.some((p) => p.id === id)) ?? [];
  if (others.length === 0 || room.players.length >= room.maxPlayers) return null;
  return (
    <section aria-label="Invite friends">
      <h2>Invite friends</h2>
      {error && <p role="alert">{error}</p>}
      <ul className="rows">
        {others.map(({ id, name, picture }) => (
          <li key={id}>
            <span>
              <Avatar picture={picture} />
              {name}
            </span>
            {invited.includes(id) ? (
              <small>Invited</small>
            ) : (
              <button
                type="button"
                aria-label={`Invite ${name}`}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await friends.invite(id, room.code);
                    setInvited([...invited, id]);
                  })
                }
              >
                Invite
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

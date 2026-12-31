import { Avatar } from '@vibey/avatars/ui';
import type { Person } from '@vibey/protocol';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { friends } from '../api.ts';
import { CopyLink } from '../components/CopyLink.tsx';
import { FriendButton } from '../components/FriendButton.tsx';
import { useAction } from '../components/useAction.ts';
import { useFriends } from '../friends.tsx';

export function Friends() {
  const { view, error: loadError, refresh } = useFriends();
  const { busy, error, run } = useAction();
  if (!view) return loadError ? <p role="alert">{loadError}</p> : <p>Loading…</p>;

  const link = `${window.location.origin}/add-friend/${view.linkCode}`;
  const remove = (person: Person) =>
    run(async () => {
      await friends.remove(person.id);
      await refresh();
    });
  return (
    <>
      <Link to="/">← All games</Link>
      <h1>Friends</h1>
      {(error || loadError) && <p role="alert">{error || loadError}</p>}

      <People title="Friend requests" people={view.received}>
        {(person) => (
          <>
            <FriendButton person={person} />
            <button
              type="button"
              className="quiet"
              aria-label={`Decline ${person.name}`}
              disabled={busy}
              onClick={() => remove(person)}
            >
              Decline
            </button>
          </>
        )}
      </People>

      {view.friends.length === 0 && (
        <p className="empty">No friends here yet. Send someone your friend link to add them.</p>
      )}
      <People title="Your friends" people={view.friends}>
        {({ id, name }) => (
          <Link to={`/players/${id}`} className="button" aria-label={`Profile of ${name}`}>
            Profile
          </Link>
        )}
      </People>

      <section>
        <h2>Your friend link</h2>
        <p>Anyone who opens it can send you a friend request.</p>
        <div className="actions">
          <CopyLink label="Your friend link" link={link} />
          <button
            type="button"
            className="quiet"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('Make a new link? The old one will stop working.')) return;
              run(async () => {
                await friends.replaceLink();
                await refresh();
              });
            }}
          >
            Make a new link
          </button>
        </div>
      </section>

      <People title="Played with recently" people={view.recent}>
        {(person) => <FriendButton person={person} />}
      </People>
      <People title="Requests you sent" people={view.sent}>
        {(person) => (
          <button
            type="button"
            className="quiet"
            aria-label={`Cancel request to ${person.name}`}
            disabled={busy}
            onClick={() => remove(person)}
          >
            Cancel
          </button>
        )}
      </People>
    </>
  );
}

function People({
  title,
  people,
  children,
}: {
  title: string;
  people: Person[];
  children: (person: Person) => ReactNode;
}) {
  if (people.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2>{title}</h2>
      <ul className="rows">
        {people.map((person) => (
          <li key={person.id}>
            <span>
              <Avatar picture={person.picture} />
              {person.name}
            </span>
            {children(person)}
          </li>
        ))}
      </ul>
    </section>
  );
}

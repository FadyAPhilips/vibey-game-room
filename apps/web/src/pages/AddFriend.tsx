import { Avatar } from '@vibey/avatars/ui';
import type { Person } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { friends, messageFrom } from '../api.ts';
import { useAction } from '../components/useAction.ts';
import { useFriends } from '../friends.tsx';

/** Where someone's friend link leads. */
export function AddFriend() {
  const { code = '' } = useParams();
  const { view, relationTo, refresh } = useFriends();
  const { busy, error, run } = useAction();
  const [person, setPerson] = useState<Person>();
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let current = true;
    friends.byLink(code).then(
      (found) => current && setPerson(found),
      (cause) => current && setLoadError(messageFrom(cause)),
    );
    return () => {
      current = false;
    };
  }, [code]);

  if (loadError) return <p role="alert">{loadError}</p>;
  if (!person || !view) return <p>Loading…</p>;
  const relation = relationTo(person.id);
  return (
    <div className="person">
      <Avatar picture={person.picture} />
      <h1>{person.name}</h1>
      {error && <p role="alert">{error}</p>}
      {relation === 'self' && <p>This is your own friend link. Send it to someone else.</p>}
      {relation === 'friends' && <p>You're friends.</p>}
      {relation === 'sent' && <p>Friend request sent. {person.name} has to accept it.</p>}
      {(relation === 'none' || relation === 'received') && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await friends.requestByLink(code);
              await refresh();
            })
          }
        >
          {relation === 'none' ? 'Add friend' : 'Accept friend request'}
        </button>
      )}
      <Link to="/friends">Go to your friends</Link>
    </div>
  );
}

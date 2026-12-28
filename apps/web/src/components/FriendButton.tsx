import type { Person } from '@vibey/protocol';
import { friends } from '../api.ts';
import { useFriends } from '../friends.tsx';
import { useAction } from './useAction.ts';

/** Adds someone, or answers their request. Shows nothing for friends and the player themselves. */
export function FriendButton({ person }: { person: Person }) {
  const { view, relationTo, refresh } = useFriends();
  const { busy, error, run } = useAction();
  const relation = relationTo(person.id);
  if (!view || relation === 'self' || relation === 'friends') return null;
  if (relation === 'sent') return <small>Friend request sent</small>;

  const isAnswer = relation === 'received';
  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-label={isAnswer ? `Accept ${person.name}` : `Add ${person.name} as a friend`}
        onClick={() =>
          run(async () => {
            await friends.request(person.id);
            await refresh();
          })
        }
      >
        {isAnswer ? 'Accept' : 'Add friend'}
      </button>
      {error && <small role="alert">{error}</small>}
    </>
  );
}

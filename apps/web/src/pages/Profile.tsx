import { Avatar } from '@vibey/avatars/ui';
import type { GameRecord, HeadToHead, PastMatch, Profile as ProfileView } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { friends, messageFrom, players } from '../api.ts';
import { auth } from '../auth.ts';
import { CopyPlayed } from '../components/CopyPlayed.tsx';
import { FriendButton } from '../components/FriendButton.tsx';
import { NameEditor } from '../components/NameEditor.tsx';
import { PicturePicker } from '../components/PicturePicker.tsx';
import { useAction } from '../components/useAction.ts';
import { useFriends } from '../friends.tsx';
import { findGame } from '../games.ts';

export function Profile({ userId, image }: { userId: string; image: string | null | undefined }) {
  const { id = '' } = useParams();
  // Becoming friends can show more, so it loads again. So does a new picture.
  const relation = useFriends().relationTo(id);
  const [profile, setProfile] = useState<ProfileView>();
  const [error, setError] = useState('');
  const [changes, setChanges] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the last three only say when to load again
  useEffect(() => {
    let current = true;
    players.profile(id).then(
      (loaded) => {
        if (!current) return;
        setProfile(loaded);
        setError('');
      },
      (cause) => {
        if (!current) return;
        setProfile(undefined);
        setError(messageFrom(cause));
      },
    );
    return () => {
      current = false;
    };
  }, [id, relation, image, changes]);

  if (error) return <p role="alert">{error}</p>;
  if (profile?.id !== id) return <p>Loading…</p>;
  const isMe = id === userId;
  const { name, picture, details } = profile;
  return (
    <>
      <header className="profile">
        <Avatar picture={picture} />
        <div>
          {isMe ? (
            <NameEditor name={name} onSaved={() => setChanges(changes + 1)} />
          ) : (
            <h1>{name}</h1>
          )}
          {details && <small>Playing since {monthOf(details.joinedAt)}</small>}
        </div>
        {isMe ? (
          <>
            <PicturePicker current={picture} />
            <button type="button" className="quiet" onClick={() => auth.signOut()}>
              Sign out
            </button>
          </>
        ) : relation === 'friends' ? (
          <Unfriend id={id} name={name} />
        ) : (
          <FriendButton person={profile} />
        )}
      </header>
      {details ? (
        <>
          {details.together.length > 0 && <Together name={name} rows={details.together} />}
          <h2>Stats</h2>
          {details.games.length === 0 && (
            <p className="empty">Stats show up here after the first finished match.</p>
          )}
          {details.games.map((record) => (
            <Stats key={record.gameId} record={record} />
          ))}
          <History key={id} id={id} isMe={isMe} />
        </>
      ) : (
        <p className="empty">
          You can see {name}'s matches and stats once you're friends or have played together.
        </p>
      )}
    </>
  );
}

const monthOf = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const nameOf = (gameId: string) => findGame(gameId)?.name ?? gameId;

function Unfriend({ id, name }: { id: string; name: string }) {
  const navigate = useNavigate();
  const { refresh } = useFriends();
  const { busy, error, run } = useAction();
  return (
    <>
      <small>Friends</small>
      <button
        type="button"
        className="quiet"
        disabled={busy}
        onClick={() => {
          if (!window.confirm(`Remove ${name} from your friends?`)) return;
          run(async () => {
            await friends.remove(id);
            navigate('/friends');
            await refresh();
          });
        }}
      >
        Remove friend
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}

/** How the player did against the one whose profile this is. */
function Together({ name, rows }: { name: string; rows: HeadToHead[] }) {
  return (
    <section aria-label={`You and ${name}`}>
      <h2>You and {name}</h2>
      <ul className="rows">
        {rows.map(({ gameId, played, mine, theirs }) => (
          <li key={gameId}>
            <span>
              <strong>{nameOf(gameId)}</strong>
              <br />
              <small>
                {played} {played === 1 ? 'match' : 'matches'} together
              </small>
            </span>
            <span>
              You won <strong>{mine}</strong>
            </span>
            <span>
              {name} won <strong>{theirs}</strong>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Stats({ record }: { record: GameRecord }) {
  const { played, won, drawn, score } = record;
  const figures = [
    { name: 'Played', value: played },
    { name: 'Won', value: `${won} (${Math.round((won / played) * 100)}%)` },
    ...(drawn > 0 ? [{ name: 'Drawn', value: drawn }] : []),
    ...(score
      ? [
          { name: 'Best score', value: score.best },
          { name: 'Average score', value: Math.round(score.average * 10) / 10 },
        ]
      : []),
    ...record.stats,
  ];
  return (
    <section aria-label={`${nameOf(record.gameId)} stats`}>
      <h3>{nameOf(record.gameId)}</h3>
      <dl className="stats">
        {figures.map(({ name, value }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Copy({ match: { id, gameId, endedAt } }: { match: PastMatch }) {
  const game = findGame(gameId);
  return game?.creations ? <CopyPlayed game={game} matchId={id} endedAt={endedAt} /> : null;
}

const OUTCOMES = {
  won: 'Won',
  lost: 'Lost',
  draw: 'Draw',
  unfinished: 'Ended early',
  left: 'Left',
};

function History({ id, isMe }: { id: string; isMe: boolean }) {
  const [matches, setMatches] = useState<PastMatch[]>();
  const [hasMore, setHasMore] = useState(false);
  const { busy, error, run } = useAction();

  // biome-ignore lint/correctness/useExhaustiveDependencies: loads once, as every player has their own
  useEffect(() => {
    run(() => load());
  }, []);
  async function load(before?: string) {
    const page = await players.matches(id, before);
    setMatches((shown) => (before ? [...(shown ?? []), ...page.matches] : page.matches));
    setHasMore(page.hasMore);
  }

  return (
    <section aria-label="Match history">
      <h2>Match history</h2>
      {error && <p role="alert">{error}</p>}
      {matches?.length === 0 && <p className="empty">No matches yet.</p>}
      <ul className="rows history">
        {matches?.map((match) => (
          <li key={match.id}>
            <span>
              <strong>{nameOf(match.gameId)}</strong>{' '}
              <small>
                {new Date(match.endedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
              </small>
              <br />
              {match.players.map((player, i) => (
                <span key={player.id}>
                  {i > 0 && ', '}
                  {player.outcome === 'won' && '🏆 '}
                  {isMe && player.id !== id ? (
                    <Link to={`/players/${player.id}`}>{player.name}</Link>
                  ) : (
                    player.name
                  )}
                  {player.outcome === 'left' && ' (left)'}
                  {player.score !== null && ` ${player.score}`}
                </span>
              ))}
              {match.leftBy && (
                <>
                  <br />
                  <small>{match.leftBy} left</small>
                </>
              )}
            </span>
            {match.canCopy && <Copy match={match} />}
            <span className={`outcome ${match.outcome}`}>{OUTCOMES[match.outcome]}</span>
          </li>
        ))}
      </ul>
      {hasMore && (
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={() => run(() => load(matches?.at(-1)?.endedAt))}
        >
          Show more
        </button>
      )}
    </section>
  );
}

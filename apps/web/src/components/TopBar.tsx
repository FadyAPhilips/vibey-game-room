import { pictureOf } from '@vibey/avatars';
import { Avatar } from '@vibey/avatars/ui';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { auth } from '../auth.ts';
import { useFriends } from '../friends.tsx';

/** The bar at the top. In a room it holds the way back, the game's name and the room's buttons. */
export function TopBar({
  back,
  title = 'Vibey Game Room',
  children,
}: {
  back?: { to: string; label: string };
  title?: string;
  children?: ReactNode;
}) {
  const { data: session } = auth.useSession();
  const waiting = useFriends().view?.received.length ?? 0;
  return (
    <header className="topbar">
      {back ? (
        <>
          <Link to={back.to} className="back" aria-label={back.label} title={back.label}>
            ←
          </Link>
          <h1 className="brand">{title}</h1>
        </>
      ) : (
        <Link to="/" className="brand">
          {title}
        </Link>
      )}
      {children ??
        (session && (
          <>
            <Link to="/friends">
              Friends
              {waiting > 0 && (
                <span className="badge" title={waiting === 1 ? '1 request' : `${waiting} requests`}>
                  {waiting}
                </span>
              )}
            </Link>
            <Link to={`/players/${session.user.id}`} className="me" title="Your profile">
              <Avatar picture={pictureOf(session.user)} />
              <span>{session.user.name}</span>
            </Link>
          </>
        ))}
    </header>
  );
}

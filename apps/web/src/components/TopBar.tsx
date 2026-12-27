import { animalOf } from '@vibey/avatars';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { auth } from '../auth.ts';
import { PicturePicker } from './PicturePicker.tsx';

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
      {children ?? (
        <>
          {session && <PicturePicker current={animalOf(session.user)} name={session.user.name} />}
          <button type="button" className="quiet" onClick={() => auth.signOut()}>
            Sign out
          </button>
        </>
      )}
    </header>
  );
}

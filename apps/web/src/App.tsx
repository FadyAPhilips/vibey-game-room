import { Link, Route, Routes } from 'react-router';
import { auth } from './auth.ts';
import { GameMenu } from './pages/GameMenu.tsx';
import { Launcher } from './pages/Launcher.tsx';
import { Room } from './pages/Room.tsx';
import { SignIn } from './pages/SignIn.tsx';

export function App() {
  const { data: session, isPending, error, refetch } = auth.useSession();

  if (isPending) return <p className="notice">Loading…</p>;
  if (error) {
    return (
      <div className="notice" role="alert">
        <p>Could not reach the game server.</p>
        <button type="button" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  }
  // The address is kept, so an invite link still works after signing in.
  if (!session) return <SignIn />;

  return (
    <>
      <header className="topbar">
        <Link to="/" className="brand">
          Vibey Game Room
        </Link>
        <span>{session.user.name}</span>
        <button type="button" className="quiet" onClick={() => auth.signOut()}>
          Sign out
        </button>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<Launcher />} />
          <Route path="/games/:gameId" element={<GameMenu />} />
          <Route path="/rooms/:code" element={<Room userId={session.user.id} />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  );
}

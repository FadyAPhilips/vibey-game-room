import { Outlet, Route, Routes } from 'react-router';
import { auth } from './auth.ts';
import { TopBar } from './components/TopBar.tsx';
import { Creations } from './pages/Creations.tsx';
import { EditCreation } from './pages/EditCreation.tsx';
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
    <Routes>
      <Route element={<Page />}>
        <Route path="/" element={<Launcher />} />
        <Route path="/games/:gameId" element={<GameMenu />} />
        <Route path="/games/:gameId/creations" element={<Creations />} />
        <Route path="/games/:gameId/creations/:id" element={<EditCreation />} />
        <Route path="*" element={<p>Page not found.</p>} />
      </Route>
      {/* A room has its own top bar, and uses the whole screen during a match. */}
      <Route path="/rooms/:code" element={<Room userId={session.user.id} />} />
    </Routes>
  );
}

function Page() {
  return (
    <>
      <TopBar />
      <main>
        <Outlet />
      </main>
    </>
  );
}

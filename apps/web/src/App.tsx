import { useState } from 'react';
import { Outlet, Route, Routes, useLocation } from 'react-router';
import { auth } from './auth.ts';
import { Invitations } from './components/Invitations.tsx';
import { TopBar } from './components/TopBar.tsx';
import { FriendsProvider } from './friends.tsx';
import { AddFriend } from './pages/AddFriend.tsx';
import { Changelog } from './pages/Changelog.tsx';
import { ContinueToCrowns } from './pages/ContinueToCrowns.tsx';
import { Creations } from './pages/Creations.tsx';
import { EditCreation } from './pages/EditCreation.tsx';
import { Friends } from './pages/Friends.tsx';
import { GameMenu } from './pages/GameMenu.tsx';
import { Launcher } from './pages/Launcher.tsx';
import { Profile } from './pages/Profile.tsx';
import { ResetPassword } from './pages/ResetPassword.tsx';
import { Room } from './pages/Room.tsx';
import { Shared } from './pages/Shared.tsx';
import { SignIn } from './pages/SignIn.tsx';

export function App() {
  const { data: session, isPending, error, refetch } = auth.useSession();
  const { pathname } = useLocation();
  // Only the first time. Later checks happen behind the page, which would lose what it was showing.
  const [isReady, setIsReady] = useState(false);
  if (!isPending && !isReady) setIsReady(true);

  // The link in an email opens this, signed in or not.
  if (pathname === '/reset-password') return <ResetPassword />;

  if (!isReady) return <p className="notice">Loading…</p>;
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

  if (pathname === '/continue-to-crowns') return <ContinueToCrowns />;

  const { id, image } = session.user;
  return (
    <FriendsProvider key={id} userId={id}>
      <Invitations />
      <Routes>
        <Route element={<Page />}>
          <Route path="/" element={<Launcher />} />
          <Route path="/games/:gameId" element={<GameMenu />} />
          <Route path="/games/:gameId/creations" element={<Creations />} />
          <Route path="/games/:gameId/creations/:id" element={<EditCreation />} />
          <Route path="/games/:gameId/saved/:optionId" element={<Creations />} />
          <Route path="/games/:gameId/saved/:optionId/:id" element={<EditCreation />} />
          <Route path="/shared/:code" element={<Shared />} />
          <Route path="/changelog" element={<Changelog />} />
          <Route path="/friends" element={<Friends />} />
          <Route path="/add-friend/:code" element={<AddFriend />} />
          <Route path="/players/:id" element={<Profile userId={id} image={image} />} />
          <Route path="*" element={<p>Page not found.</p>} />
        </Route>
        {/* A room has its own top bar, and uses the whole screen during a match. */}
        <Route path="/rooms/:code" element={<Room userId={id} />} />
      </Routes>
    </FriendsProvider>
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

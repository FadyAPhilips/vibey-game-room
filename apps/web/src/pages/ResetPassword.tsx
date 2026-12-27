import { type FormEvent, useState } from 'react';
import { auth } from '../auth.ts';
import { NewPassword } from '../components/NewPassword.tsx';
import { useRequest } from '../components/useRequest.ts';

/** Opened from the link in an email. */
export function ResetPassword() {
  const token = new URLSearchParams(window.location.search).get('token');
  const [done, setDone] = useState(false);
  const { busy, error, run } = useRequest();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    const newPassword = String(new FormData(event.currentTarget).get('password'));
    const result = await run(() => auth.resetPassword({ newPassword, token }));
    if (result && !result.error) setDone(true);
  }

  // A full page load, so that nothing remembers the old session.
  const toSignIn = (
    <a className="button" href="/">
      Go to sign in
    </a>
  );
  if (!token) {
    return (
      <main className="sign-in">
        <h1>This link no longer works</h1>
        <p>Links work once, for one hour. Choose "Forgot your password?" to get a new one.</p>
        {toSignIn}
      </main>
    );
  }
  if (done) {
    return (
      <main className="sign-in">
        <h1>Password changed</h1>
        <p>You have been signed out everywhere. Sign in with your new password.</p>
        {toSignIn}
      </main>
    );
  }
  return (
    <main className="sign-in">
      <h1>Choose a new password</h1>
      <form onSubmit={submit}>
        <NewPassword label="New password" />
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          Save password
        </button>
      </form>
    </main>
  );
}

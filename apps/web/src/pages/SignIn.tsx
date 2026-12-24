import { type FormEvent, useEffect, useState } from 'react';
import { auth } from '../auth.ts';

export function SignIn() {
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [discord, setDiscord] = useState(false);

  useEffect(() => {
    fetch('/api/login-options')
      .then((res) => res.json())
      .then((options) => setDiscord(options.discord))
      .catch(() => setDiscord(false));
  }, []);

  async function run(action: () => Promise<{ error: { message?: string } | null }>) {
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (result.error) setError(result.error.message || 'Something went wrong. Try again.');
    } catch {
      setError('Could not reach the game server.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email'));
    const password = String(form.get('password'));
    const name = String(form.get('name') ?? '').trim();
    run(() =>
      isNew ? auth.signUp.email({ name, email, password }) : auth.signIn.email({ email, password }),
    );
  }

  return (
    <main className="sign-in">
      <h1>Vibey Game Room</h1>
      <form onSubmit={submit}>
        {isNew && (
          <label>
            Display name
            <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="nickname" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={8}
            autoComplete={isNew ? 'new-password' : 'current-password'}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {isNew ? 'Create account' : 'Sign in'}
        </button>
      </form>
      {discord && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() =>
              auth.signIn.social({ provider: 'discord', callbackURL: window.location.href }),
            )
          }
        >
          Continue with Discord
        </button>
      )}
      <button
        type="button"
        className="quiet"
        onClick={() => {
          setIsNew(!isNew);
          setError('');
        }}
      >
        {isNew ? 'I already have an account' : 'Create a new account'}
      </button>
    </main>
  );
}

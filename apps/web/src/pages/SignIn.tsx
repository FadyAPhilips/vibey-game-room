import { type FormEvent, useEffect, useState } from 'react';
import { auth } from '../auth.ts';
import { NewPassword } from '../components/NewPassword.tsx';
import { useRequest } from '../components/useRequest.ts';

/** Why a link from an email or a Discord login brought someone back here. */
const REASONS: Record<string, string> = {
  TOKEN_EXPIRED: 'That link has expired. Sign in to get a new one.',
  INVALID_TOKEN: 'That link no longer works. Sign in to get a new one.',
  access_denied: 'Discord login was cancelled.',
  account_not_linked:
    'Your Discord email already has an account here. Sign in with your password and confirm your email first.',
  email_not_found: 'Your Discord account needs a verified email before you can use it here.',
};

function reasonFromAddress() {
  const reason = new URLSearchParams(window.location.search).get('error');
  if (!reason) return '';
  return REASONS[reason] ?? 'Could not sign you in. Try again.';
}

/** Where to go after signing in: this page, such as an invite link, without an earlier error. */
function thisPage() {
  const url = new URL(window.location.href);
  url.searchParams.delete('error');
  url.searchParams.delete('error_description');
  return url.href;
}

type Step = 'sign in' | 'create' | 'forgot' | 'confirm' | 'reset sent';

export function SignIn() {
  const [step, setStep] = useState<Step>('sign in');
  const [email, setEmail] = useState('');
  const [resent, setResent] = useState(false);
  const [options, setOptions] = useState({ discord: false, email: false });
  const { busy, error, setError, run } = useRequest(reasonFromAddress());

  useEffect(() => {
    fetch('/api/login-options')
      .then((res) => res.json())
      .then(setOptions)
      .catch(() => {});
  }, []);

  function go(next: Step) {
    setStep(next);
    setError('');
    setResent(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get('password'));
    const callbackURL = thisPage();
    if (step === 'create') {
      const name = String(form.get('name')).trim();
      const result = await run(() => auth.signUp.email({ name, email, password, callbackURL }));
      if (result?.data && !result.data.token) go('confirm');
    } else if (step === 'forgot') {
      const result = await run(() =>
        auth.requestPasswordReset({ email, redirectTo: '/reset-password' }),
      );
      if (result?.data) go('reset sent');
    } else {
      const result = await run(() => auth.signIn.email({ email, password, callbackURL }));
      if (result?.error?.code === 'EMAIL_NOT_VERIFIED') go('confirm');
    }
  }

  async function sendAgain() {
    setResent(false);
    const result = await run(() => auth.sendVerificationEmail({ email, callbackURL: thisPage() }));
    if (result?.data) setResent(true);
  }

  if (step === 'confirm' || step === 'reset sent') {
    return (
      <main className="sign-in">
        <h1>Check your email</h1>
        {step === 'confirm' ? (
          <p>
            We sent a link to <strong>{email}</strong>. Open it to confirm your email and start
            playing.
          </p>
        ) : (
          <p>
            If <strong>{email}</strong> has an account, we sent it a link to choose a new password.
          </p>
        )}
        <p>Can't find it? Look in your spam folder.</p>
        {error && <p role="alert">{error}</p>}
        {step === 'confirm' && (
          <button type="button" disabled={busy} onClick={sendAgain}>
            Send it again
          </button>
        )}
        {resent && <p role="status">Sent again.</p>}
        <button type="button" className="quiet" onClick={() => go('sign in')}>
          Back to sign in
        </button>
      </main>
    );
  }

  return (
    <main className="sign-in">
      <h1>{step === 'forgot' ? 'Forgot your password?' : 'Vibey Game Room'}</h1>
      <form onSubmit={submit}>
        {step === 'create' && (
          <label>
            Display name
            <input name="name" required maxLength={30} pattern=".*\S.*" autoComplete="nickname" />
          </label>
        )}
        <label>
          Email
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        {step === 'create' && <NewPassword label="Password" />}
        {step === 'sign in' && (
          <label>
            Password
            <input name="password" type="password" required autoComplete="current-password" />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button type="submit" disabled={busy}>
          {step === 'create' ? 'Create account' : step === 'forgot' ? 'Email me a link' : 'Sign in'}
        </button>
      </form>
      {options.discord && step !== 'forgot' && (
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() =>
              auth.signIn.social({
                provider: 'discord',
                callbackURL: thisPage(),
                errorCallbackURL: thisPage(),
              }),
            )
          }
        >
          Continue with Discord
        </button>
      )}
      {options.email && step === 'sign in' && (
        <button type="button" className="quiet" onClick={() => go('forgot')}>
          Forgot your password?
        </button>
      )}
      <button
        type="button"
        className="quiet"
        onClick={() => go(step === 'sign in' ? 'create' : 'sign in')}
      >
        {step === 'sign in' ? 'Create a new account' : 'Back to sign in'}
      </button>
    </main>
  );
}

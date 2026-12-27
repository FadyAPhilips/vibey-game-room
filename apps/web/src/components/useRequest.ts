import { useState } from 'react';

type Result = { error: { message?: string; code?: string } | null };

/** Runs one request at a time to the login system, and keeps what went wrong. */
export function useRequest(initialError = '') {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  /** Returns the result, or nothing when the server could not be reached. */
  async function run<T extends Result>(action: () => Promise<T>) {
    setBusy(true);
    setError('');
    try {
      const result = await action();
      if (result.error) setError(result.error.message || 'Something went wrong. Try again.');
      return result;
    } catch {
      setError('Could not reach the game server.');
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, setError, run };
}

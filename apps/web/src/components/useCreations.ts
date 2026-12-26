import type { Creation } from '@vibey/protocol';
import { useCallback, useEffect, useState } from 'react';
import { creations, messageFrom } from '../api.ts';

/** What this player has made for a game. Refreshed when they come back from editing in another tab. */
export function useCreations(gameId: string, wanted: boolean) {
  const [list, setList] = useState<Creation[]>();
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setList(await creations.list(gameId));
      setError('');
    } catch (cause) {
      setError(messageFrom(cause));
    }
  }, [gameId]);

  useEffect(() => {
    if (!wanted) return;
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh, wanted]);

  return { list, error, refresh };
}

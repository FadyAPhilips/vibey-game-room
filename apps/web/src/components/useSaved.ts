import { useCallback, useEffect, useState } from 'react';
import { messageFrom } from '../api.ts';

/**
 * What this player has saved. Refreshed when they come back from editing in another tab. `load` must
 * stay the same between renders.
 */
export function useSaved<T>(load: () => Promise<T[]>, wanted = true) {
  const [list, setList] = useState<T[]>();
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setList(await load());
      setError('');
    } catch (cause) {
      setError(messageFrom(cause));
    }
  }, [load]);

  useEffect(() => {
    if (!wanted) return;
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh, wanted]);

  return { list, error, refresh };
}

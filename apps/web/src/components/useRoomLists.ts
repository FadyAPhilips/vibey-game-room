import type { RoomLists } from '@vibey/protocol';
import { useCallback, useEffect, useState } from 'react';
import { messageFrom, rooms } from '../api.ts';

/** Loads the room lists on arrival, when the tab regains focus, and on request. */
export function useRoomLists(gameId?: string) {
  const [lists, setLists] = useState<RoomLists>();
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setLists(await rooms.list(gameId));
      setError('');
    } catch (cause) {
      setError(messageFrom(cause));
    }
  }, [gameId]);

  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  return { lists, error, refresh };
}

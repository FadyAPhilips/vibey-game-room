import type { ClientToServer, FriendsView, Relation, ServerToClient } from '@vibey/protocol';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import { friends, messageFrom } from './api.ts';

interface Friends {
  /** Undefined until it has loaded. */
  view: FriendsView | undefined;
  error: string;
  refresh: () => Promise<void>;
  relationTo: (playerId: string) => Relation;
}

const Context = createContext<Friends | null>(null);

/** Keeps the player's friends and invitations up to date on every page. */
export function FriendsProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const [view, setView] = useState<FriendsView>();
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setView(await friends.view());
      setError('');
    } catch (cause) {
      setError(messageFrom(cause));
    }
  }, []);

  useEffect(() => {
    const socket: Socket<ServerToClient, ClientToServer> = io({
      forceNew: true,
      transports: ['websocket'],
    });
    // Also after a reconnection, to catch up on what was missed.
    socket.on('connect', refresh);
    socket.on('friends', refresh);
    // Doesn't wait for the connection, which some networks block.
    refresh();
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, [refresh]);

  const value = useMemo(
    () => ({
      view,
      error,
      refresh,
      relationTo(playerId: string): Relation {
        const has = (list: { id: string }[] | undefined) => list?.some(({ id }) => id === playerId);
        if (playerId === userId) return 'self';
        if (has(view?.friends)) return 'friends';
        if (has(view?.received)) return 'received';
        return has(view?.sent) ? 'sent' : 'none';
      },
    }),
    [view, error, refresh, userId],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useFriends() {
  const value = useContext(Context);
  if (!value) throw new Error('useFriends needs a FriendsProvider around it.');
  return value;
}

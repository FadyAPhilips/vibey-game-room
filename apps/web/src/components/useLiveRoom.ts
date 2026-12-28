import type { ClientToServer, RoomView, ServerToClient } from '@vibey/protocol';
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/** Follows a room while it is open, as one of its players or just to watch. */
export function useLiveRoom(initial: RoomView, how: 'watch' | 'spectate') {
  const { code } = initial;
  const [room, setRoom] = useState(initial);
  const [connected, setConnected] = useState(false);
  /** Whether the server refused, or has sent them out since. */
  const [isOut, setIsOut] = useState(false);

  useEffect(() => {
    const socket: Socket<ServerToClient, ClientToServer> = io({
      forceNew: true,
      transports: ['websocket'],
    });
    // Also runs after a reconnection, which brings the room up to date again.
    socket.on('connect', () => {
      socket.emit(how, code, (ok) => {
        setConnected(ok);
        if (!ok) setIsOut(true);
      });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('room', setRoom);
    socket.on('removed', () => setIsOut(true));
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, [code, how]);

  return { room, connected, isOut };
}

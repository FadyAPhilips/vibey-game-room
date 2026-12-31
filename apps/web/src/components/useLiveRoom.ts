import type { ChatMessage, ClientToServer, RoomView, ServerToClient } from '@vibey/protocol';
import { useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

/** Follows a room while it is open, as one of its players or just to watch. */
export function useLiveRoom(initial: RoomView, how: 'watch' | 'spectate') {
  const { code } = initial;
  const [room, setRoom] = useState(initial);
  const [connected, setConnected] = useState(false);
  /** Whether the server refused, or has sent them out since. */
  const [isOut, setIsOut] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const live = useRef<Socket<ServerToClient, ClientToServer>>(null);

  useEffect(() => {
    const socket: Socket<ServerToClient, ClientToServer> = io({
      forceNew: true,
      transports: ['websocket'],
    });
    live.current = socket;
    // Also runs after a reconnection, which brings the room up to date again.
    socket.on('connect', () => {
      socket.emit(how, code, (ok) => {
        setConnected(ok);
        if (!ok) setIsOut(true);
      });
    });
    socket.on('disconnect', () => setConnected(false));
    socket.on('room', setRoom);
    socket.on('chat', (added, isAll) => setMessages((old) => (isAll ? added : [...old, ...added])));
    socket.on('removed', () => setIsOut(true));
    return () => {
      socket.off();
      socket.disconnect();
    };
  }, [code, how]);

  /** Returns what went wrong, if anything. */
  async function say(message: Pick<ChatMessage, 'matchId' | 'text' | 'after'>) {
    const problem = await live.current
      ?.timeout(5000)
      .emitWithAck('say', message)
      .catch(() => 'Could not send that. Try again.');
    return problem ?? null;
  }

  return { room, connected, isOut, messages, say };
}

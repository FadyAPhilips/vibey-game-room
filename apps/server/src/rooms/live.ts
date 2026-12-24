import type { ClientToServer, ServerToClient } from '@vibey/protocol';
import type { Server } from 'socket.io';
import type { Presence } from './presence.ts';
import { RoomError, type RoomStore } from './store.ts';

export interface SocketData {
  userId: string;
  watching?: string;
}

export type LiveServer = Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

/** Sends room changes to everyone who has the room open. */
export function createLiveRooms(
  io: LiveServer,
  store: RoomStore,
  presence: Presence,
  hostGraceMs: number,
) {
  const publishing = new Map<string, Promise<void>>();
  const hostTimers = new Map<string, NodeJS.Timeout>();

  async function send(code: string) {
    try {
      const view = await store.open(code);
      const members = new Set(view.players.map((player) => player.id));
      for (const socket of await io.in(code).fetchSockets()) {
        if (members.has(socket.data.userId)) socket.emit('room', view.viewFor(socket.data.userId));
        else {
          socket.emit('removed');
          socket.disconnect();
        }
      }
      const hostOnline = presence.isOnline(code, view.hostId);
      if (hostOnline) cancelHostTimer(code);
      else if (view.players.some((player) => player.online)) startHostTimer(code);
    } catch (error) {
      if (error instanceof RoomError && error.status === 404) {
        io.in(code).emit('removed');
        io.in(code).disconnectSockets();
      } else console.error(`Could not update room ${code}`, error);
    }
  }

  /** Updates for one room go out in order, so nobody ends up with an older state. */
  function publish(code: string) {
    const next = (publishing.get(code) ?? Promise.resolve()).then(() => send(code));
    publishing.set(code, next);
    return next.finally(() => {
      if (publishing.get(code) === next) publishing.delete(code);
    });
  }

  function cancelHostTimer(code: string) {
    clearTimeout(hostTimers.get(code));
    hostTimers.delete(code);
  }

  /** A short wait, so a host who refreshes or briefly loses connection keeps the role. */
  function startHostTimer(code: string) {
    if (hostTimers.has(code)) return;
    const timer = setTimeout(async () => {
      hostTimers.delete(code);
      try {
        if (await store.replaceAwayHost(code)) await publish(code);
      } catch (error) {
        if (!(error instanceof RoomError))
          console.error(`Could not replace host of ${code}`, error);
      }
    }, hostGraceMs);
    hostTimers.set(code, timer);
  }

  io.on('connection', (socket) => {
    const stopWatching = () => {
      const code = socket.data.watching;
      if (!code) return;
      socket.data.watching = undefined;
      presence.remove(code, socket.data.userId);
      publish(code);
    };

    socket.on('watch', async (code, answer) => {
      if (typeof code !== 'string' || typeof answer !== 'function') return;
      if (socket.data.watching) return answer(false);
      const { userId } = socket.data;
      // Claimed before the check below, so a second "watch" cannot slip in meanwhile.
      socket.data.watching = code;
      let isMember = false;
      try {
        const view = await store.get(code, userId);
        isMember = view.players.some((player) => player.id === userId);
      } catch (error) {
        if (!(error instanceof RoomError)) console.error(`Could not open room ${code}`, error);
      }
      if (!isMember || !socket.connected) {
        socket.data.watching = undefined;
        return answer(false);
      }
      presence.add(code, userId);
      socket.on('disconnect', stopWatching);
      await socket.join(code);
      answer(true);
      // This checks membership again, in case the player was removed a moment ago.
      publish(code);
    });
  });

  return {
    publish,
    close() {
      for (const timer of hostTimers.values()) clearTimeout(timer);
      hostTimers.clear();
    },
    /** Waits for updates already on their way, so the database can be closed safely. */
    settled: () => Promise.all(publishing.values()),
  };
}

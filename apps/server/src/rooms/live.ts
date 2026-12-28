import type { ClientToServer, ServerToClient } from '@vibey/protocol';
import type { Server } from 'socket.io';
import { Refusal } from '../http.ts';
import type { Presence } from './presence.ts';
import type { RoomStore } from './store.ts';

export interface SocketData {
  userId: string;
  watching?: string;
}

export type LiveServer = Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

type RoomAction = (code: string) => Promise<boolean>;

/** Sends room changes to everyone who has the room open. */
export function createLiveRooms(
  io: LiveServer,
  store: RoomStore,
  presence: Presence,
  { graceMs, emptyMs }: { graceMs: number; emptyMs: number },
) {
  const publishing = new Map<string, Promise<void>>();
  const timers = new Map<string, NodeJS.Timeout>();
  /** Turn timers. */
  const clocks = new Map<string, NodeJS.Timeout>();
  const running = new Set<Promise<void>>();
  let closing = false;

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
      const isEmpty = !view.players.some((player) => player.online);
      const hostIsAway = !presence.isOnline(code, view.hostId);
      afterGrace('host', code, hostIsAway && !isEmpty, store.replaceAwayHost);
      afterGrace('pause', code, isEmpty && view.playing && !view.paused, store.pauseIfEmpty);
      afterGrace('close', code, isEmpty && !view.playing, store.closeIfEmpty, emptyMs);
      setClock(code, view.timeLeft);
    } catch (error) {
      if (error instanceof Refusal && error.status === 404) {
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

  /**
   * Runs an action once something has been true for a while, so a refresh or a brief dropout
   * changes nothing. The action checks again for itself and returns whether it changed the room.
   */
  function afterGrace(
    name: string,
    code: string,
    isNeeded: boolean,
    action: RoomAction,
    waitMs = graceMs,
  ) {
    const key = `${name}:${code}`;
    if (!isNeeded) {
      clearTimeout(timers.get(key));
      timers.delete(key);
      return;
    }
    if (closing || timers.has(key)) return;
    const timer = setTimeout(() => {
      timers.delete(key);
      track(runAction(code, action));
    }, waitMs);
    timers.set(key, timer);
  }

  /** Every update sets this again, so it always follows the time left that players were sent. */
  function setClock(code: string, timeLeft: number | null) {
    clearTimeout(clocks.get(code));
    clocks.delete(code);
    if (closing || timeLeft === null) return;
    const timer = setTimeout(() => {
      clocks.delete(code);
      track(timeUp(code));
    }, timeLeft);
    clocks.set(code, timer);
  }

  async function timeUp(code: string) {
    try {
      await store.timeUp(code);
      // Even if nothing changed, because it was a moment early: this sets the timer again.
      await publish(code);
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(`Could not end a turn in ${code}`, error);
    }
  }

  function track(work: Promise<void>) {
    const run = work.finally(() => running.delete(run));
    running.add(run);
  }

  async function runAction(code: string, action: RoomAction) {
    try {
      if (await action(code)) await publish(code);
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(`Could not update room ${code}`, error);
    }
  }

  async function closeUnusedRooms() {
    try {
      await store.markUsed(presence.activeRooms());
      for (const code of await store.unusedRooms()) {
        if (closing) return;
        await runAction(code, store.closeIfUnused);
      }
    } catch (error) {
      console.error('Could not clean up rooms', error);
    }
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
        if (!(error instanceof Refusal)) console.error(`Could not open room ${code}`, error);
      }
      if (!isMember || !socket.connected) {
        socket.data.watching = undefined;
        return answer(false);
      }
      presence.add(code, userId);
      store.markUsed([code]).catch((error) => console.error(`Could not mark ${code}`, error));
      socket.on('disconnect', stopWatching);
      await socket.join(code);
      answer(true);
      // This checks membership again, in case the player was removed a moment ago.
      publish(code);
    });
  });

  return {
    publish,
    /**
     * After a restart. Turn timers carry on, and as nobody is connected yet, matches nobody returns
     * to are paused.
     */
    async continueMatches() {
      for (const code of await store.roomsInPlay()) await runAction(code, store.restartClock);
    },
    /** Deletes rooms nobody has opened for a long time. Run this once a day. */
    cleanUp() {
      const run = closeUnusedRooms();
      track(run);
      return run;
    },
    /** Finishes work already under way, so the database can be closed safely. */
    async close() {
      closing = true;
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
      for (const timer of clocks.values()) clearTimeout(timer);
      clocks.clear();
      await Promise.all(running);
      await Promise.all(publishing.values());
    },
  };
}

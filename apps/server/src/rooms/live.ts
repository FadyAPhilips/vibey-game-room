import type { ClientToServer, ServerToClient } from '@vibey/protocol';
import type { Server } from 'socket.io';
import { Refusal } from '../http.ts';
import { createChat } from './chat.ts';
import { Presence } from './presence.ts';
import type { RoomStore } from './store.ts';

export interface SocketData {
  userId: string;
  watching?: string;
  /** Whether they only watch the match there. */
  isSpectator?: boolean;
}

export type LiveServer = Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

/** Every one of them is sent every move, which counts towards what we can send in a month. */
const MOST_SPECTATORS = 10;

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
  /** Kept apart, because people watching don't keep a room or a match going. */
  const spectating = new Presence();
  const chat = createChat();
  let closing = false;

  async function send(code: string) {
    try {
      const watching = spectating.usersIn(code);
      const view = await store.open(code, watching);
      const members = new Set(view.players.map((player) => player.id));
      for (const socket of await io.in(code).fetchSockets()) {
        const { userId, isSpectator } = socket.data;
        // They arrived while this was being prepared. An update of their own comes next.
        if (isSpectator && !watching.includes(userId)) continue;
        const mayWatch = isSpectator && view.spectators.some(({ id }) => id === userId);
        if (members.has(userId) || mayWatch) socket.emit('room', view.viewFor(userId));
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
        chat.forget(code);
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

  async function check(code: string, isAllowed: () => Promise<boolean>) {
    try {
      return await isAllowed();
    } catch (error) {
      if (!(error instanceof Refusal)) console.error(`Could not open room ${code}`, error);
      return false;
    }
  }
  const isPlayer = (code: string, userId: string) =>
    check(code, async () => {
      const { players } = await store.get(code, userId);
      return players.some(({ id }) => id === userId);
    });
  const canSpectate = (code: string, userId: string) =>
    check(code, async () => {
      const { spectators } = await store.open(code, [userId]);
      return spectators.length > 0;
    });

  function hasSpace(code: string, userId: string) {
    const already = spectating.usersIn(code);
    return already.length < MOST_SPECTATORS || already.includes(userId);
  }

  io.on('connection', (socket) => {
    const stopWatching = () => {
      const code = socket.data.watching;
      if (!code) return;
      socket.data.watching = undefined;
      (socket.data.isSpectator ? spectating : presence).remove(code, socket.data.userId);
      publish(code);
    };

    async function openRoom(code: unknown, answer: unknown, isSpectator: boolean) {
      if (typeof code !== 'string' || typeof answer !== 'function') return;
      if (socket.data.watching) return answer(false);
      const { userId } = socket.data;
      // Claimed before the check below, so a second request cannot slip in meanwhile.
      socket.data.watching = code;
      socket.data.isSpectator = isSpectator;
      const isAllowed = await (isSpectator ? canSpectate(code, userId) : isPlayer(code, userId));
      // Checked last, so that people who arrive together can't all take the same place.
      const fits = !isSpectator || hasSpace(code, userId);
      if (!isAllowed || !fits || !socket.connected) {
        socket.data.watching = undefined;
        return answer(false);
      }
      (isSpectator ? spectating : presence).add(code, userId);
      if (!isSpectator) {
        store.markUsed([code]).catch((error) => console.error(`Could not mark ${code}`, error));
      }
      socket.on('disconnect', stopWatching);
      await socket.join(code);
      answer(true);
      socket.emit('chat', chat.messagesIn(code), true);
      // This checks again, in case the player was removed a moment ago.
      publish(code);
    }
    socket.on('watch', (code, answer) => openRoom(code, answer, false));
    socket.on('spectate', (code, answer) => openRoom(code, answer, true));
    socket.on('say', (message, answer) => {
      if (typeof answer !== 'function') return;
      const { watching: code, isSpectator, userId } = socket.data;
      // Whoever leaves or is removed is disconnected, so this is someone in the room.
      if (!code || !socket.rooms.has(code) || isSpectator) {
        return answer('Only players can write here.');
      }
      try {
        io.in(code).emit('chat', [chat.say(code, userId, message)], false);
        answer(null);
      } catch (error) {
        if (!(error instanceof Refusal)) throw error;
        answer(error.message);
      }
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

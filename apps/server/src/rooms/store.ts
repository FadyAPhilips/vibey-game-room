import { randomInt, randomUUID } from 'node:crypto';
import { pictureOf } from '@vibey/avatars';
import {
  createRandom,
  type Game,
  IllegalMove,
  isCreation,
  playerLimits,
  playMove,
  readOption,
  readOptions,
  SPECTATOR,
} from '@vibey/engine';
import type { MatchView, RoomLists, RoomView } from '@vibey/protocol';
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { newCode } from '../codes.ts';
import { toCreation } from '../creations/store.ts';
import type { Database, Tx } from '../db/index.ts';
import { creation, invitation, match, room, roomMember, user } from '../db/schema.ts';
import { Refusal } from '../http.ts';
import { saveResult } from '../players/results.ts';
import { bonusOf, startClock, stopClock, timeLeft, updateClock } from './clock.ts';
import { createMatches } from './matches.ts';
import type { Presence } from './presence.ts';

const random = createRandom((max) => randomInt(max));

/** A timed match pauses after this many missed turns for each player, without any move. */
const MISSED_TURNS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a room stays once nobody has it open. */
const KEPT_MS = DAY_MS;
/** The same for a room with an unfinished match. The site tells players about this. */
const KEPT_IN_MATCH_MS = 30 * DAY_MS;

export function createRoomStore(db: Database, presence: Presence, games: Game[]) {
  const matches = createMatches(db);
  const findGame = (id: string) => games.find((game) => game.id === id);
  /** How often time ran out in a room since anyone last did something. */
  const missed = new Map<string, number>();

  const canWatch = (view: RoomView) =>
    view.allowSpectators && findGame(view.gameId)?.spectators === true;

  /** A match from before a rules update, made ready for the current rules. */
  function upgraded(row: typeof match.$inferSelect | undefined) {
    if (!row) return;
    const game = findGame(row.gameId);
    if (!game?.upgrade || row.gameVersion >= game.version) return row;
    const state = game.upgrade(row.state, row.gameVersion);
    return { ...row, state, gameVersion: game.version };
  }

  async function load(codes: string[]): Promise<RoomView[]> {
    if (codes.length === 0) return [];
    const rows = await db
      .select({
        room,
        userId: user.id,
        ready: roomMember.ready,
        name: user.name,
        image: user.image,
        matchId: match.id,
        pausedAt: match.pausedAt,
      })
      .from(room)
      .innerJoin(roomMember, eq(roomMember.roomCode, room.code))
      .innerJoin(user, eq(user.id, roomMember.userId))
      .leftJoin(match, and(eq(match.roomCode, room.code), isNull(match.endedAt)))
      .where(and(inArray(room.code, codes), eq(roomMember.removed, false)))
      .orderBy(asc(room.createdAt), asc(room.code), asc(roomMember.joinedAt), asc(user.id));

    const views = new Map<string, RoomView>();
    for (const row of rows) {
      const { code, gameId, hostId, isPublic, allowSpectators } = row.room;
      const game = findGame(gameId);
      if (!game) continue;
      let view = views.get(code);
      if (!view) {
        const options = readOptions(game.options, row.room.options);
        const { min, max } = playerLimits(game, options);
        view = {
          code,
          gameId,
          hostId,
          isPublic,
          allowSpectators,
          spectators: [],
          minPlayers: min,
          maxPlayers: max,
          options,
          playing: row.matchId !== null,
          paused: row.pausedAt !== null,
          players: [],
        };
        views.set(code, view);
      }
      const online = presence.isOnline(code, row.userId);
      const picture = pictureOf({ id: row.userId, image: row.image });
      view.players.push({ id: row.userId, name: row.name, picture, online, ready: row.ready });
    }
    return [...views.values()];
  }

  /** The latest match in a room, with a function giving each player only what they may see. */
  async function loadMatch(code: string): Promise<{
    timeLeft: number | null;
    viewFor: (userId: string) => MatchView | undefined;
    /** Only what everyone may see. */
    publicView: () => MatchView | undefined;
  }> {
    const row = upgraded(await matches.latest(code));
    const game = row && findGame(row.gameId);
    if (!game) return { timeLeft: null, viewFor: () => undefined, publicView: () => undefined };

    const users = await db
      .select({ id: user.id, name: user.name, image: user.image })
      .from(user)
      .where(inArray(user.id, row.seats));
    const playerOf = (id: string) => {
      const found = users.find((user) => user.id === id);
      return { id, name: found?.name ?? 'Someone', picture: pictureOf(found ?? { id }) };
    };
    const winners = game.winners(row.state);
    const active = row.endedAt || row.pausedAt ? [] : game.active(row.state);
    const shared = {
      id: row.id,
      players: row.seats.map(playerOf),
      active,
      turn: active.length > 0 && game.turn ? game.turn(row.state) : active,
      winners,
      scores: (winners && game.scores?.(row.state)) ?? null,
      paused: !row.endedAt && row.pausedAt !== null,
      timeLeft: row.endedAt ? null : timeLeft(row.clock, Date.now()),
      bonusTime: bonusOf(row.clock),
      ended: row.endedAt !== null,
      leftBy: row.leftBy && playerOf(row.leftBy).name,
    };
    return {
      timeLeft: shared.timeLeft,
      viewFor(userId) {
        const seat = row.seats.indexOf(userId);
        return seat < 0 ? undefined : { ...shared, seat, view: game.viewFor(row.state, seat) };
      },
      publicView: () =>
        game.spectators
          ? { ...shared, seat: SPECTATOR, view: game.viewFor(row.state, SPECTATOR) }
          : undefined,
    };
  }

  /** Who of these people may watch. Players and people the host removed may not. */
  async function findSpectators(code: string, userIds: string[]) {
    if (userIds.length === 0) return [];
    const rows = await db
      .select({ id: user.id, name: user.name, image: user.image })
      .from(user)
      .leftJoin(roomMember, and(eq(roomMember.roomCode, code), eq(roomMember.userId, user.id)))
      .where(and(inArray(user.id, userIds), isNull(roomMember.userId)))
      .orderBy(asc(user.name), asc(user.id));
    return rows.map(({ id, name, image }) => ({ id, name, picture: pictureOf({ id, image }) }));
  }

  /** Loads a room once, to be shown to its players and to those who want to watch. */
  async function open(code: string, watching: string[] = []) {
    const [view] = await load([code]);
    if (!view) throw new Refusal(404, 'This room no longer exists.');
    const latest = await loadMatch(code);
    view.spectators = canWatch(view) ? await findSpectators(code, watching) : [];
    const isIn = (people: { id: string }[], userId: string) =>
      people.some(({ id }) => id === userId);
    return {
      ...view,
      /** Until the turn timer runs out, or null while it isn't running. */
      timeLeft: view.paused ? null : latest.timeLeft,
      // Someone who left keeps their seat number, but may no longer follow the match.
      viewFor: (userId: string): RoomView => ({
        ...view,
        match: isIn(view.players, userId)
          ? latest.viewFor(userId)
          : isIn(view.spectators, userId)
            ? latest.publicView()
            : undefined,
      }),
    };
  }

  const get = async (code: string, userId: string) => (await open(code)).viewFor(userId);

  /** Locks the room, so simultaneous joins, leaves and host changes happen one at a time. */
  function change<T>(
    code: string,
    action: (tx: Tx, locked: typeof room.$inferSelect) => Promise<T>,
  ) {
    return db.transaction(async (tx) => {
      const [locked] = await tx.select().from(room).where(eq(room.code, code)).for('update');
      if (!locked) throw new Refusal(404, 'This room no longer exists.');
      return action(tx, locked);
    });
  }

  const currentMembers = (tx: Tx, code: string) =>
    tx
      .select({ userId: roomMember.userId, ready: roomMember.ready })
      .from(roomMember)
      .where(and(eq(roomMember.roomCode, code), eq(roomMember.removed, false)))
      .orderBy(asc(roomMember.joinedAt), asc(roomMember.userId));

  const memberRow = (code: string, userId: string) =>
    and(eq(roomMember.roomCode, code), eq(roomMember.userId, userId));

  /** Everyone has to say again that they are ready. */
  const clearReady = (tx: Tx, code: string) =>
    tx.update(roomMember).set({ ready: false }).where(eq(roomMember.roomCode, code));

  function requireHost(locked: { hostId: string }, userId: string) {
    if (locked.hostId !== userId) throw new Refusal(403, 'Only the host can do that.');
  }

  const currentMatch = async (tx: Tx, code: string) => upgraded(await matches.current(tx, code));

  async function requireMatch(tx: Tx, code: string) {
    const current = await currentMatch(tx, code);
    if (!current) throw new Refusal(409, 'This match is over.');
    return current;
  }

  /** Saves the match after something happened in it, and ends it if someone has won. */
  async function saveState(tx: Tx, game: Game, current: typeof match.$inferSelect, state: unknown) {
    const now = Date.now();
    const clock = updateClock(current.clock, game.countdowns?.(state) ?? [], now);
    await matches.update(tx, current.id, {
      state,
      gameVersion: current.gameVersion,
      clock: current.pausedAt ? stopClock(clock, now) : clock,
    });
    if (game.winners(state)) await endMatch(tx, { ...current, state }, null);
  }

  /** Ends the match, and keeps the result for the players' profiles. */
  async function endMatch(tx: Tx, current: typeof match.$inferSelect, leftBy: string | null) {
    const endedAt = new Date();
    await matches.update(tx, current.id, { endedAt, leftBy });
    // Nobody can join during a match, so whoever isn't here now has left it.
    const members = (await currentMembers(tx, current.roomCode)).map(({ userId }) => userId);
    const game = findGame(current.gameId);
    const [setup] = await tx
      .select({ options: room.options })
      .from(room)
      .where(eq(room.code, current.roomCode));
    // They can't change during a match, so these are what it was played with.
    const options = readOptions(game?.options, setup?.options);
    await saveResult(tx, game, { ...current, endedAt, leftBy }, members, options);
  }

  const pauseMatch = (tx: Tx, { id, clock }: typeof match.$inferSelect) =>
    matches.update(tx, id, { pausedAt: new Date(), clock: stopClock(clock, Date.now()) });

  /** Carries on without someone who left the room, or ends the match if the game can't. */
  async function leaveMatch(tx: Tx, code: string, userId: string) {
    const current = await currentMatch(tx, code);
    if (!current) return;
    const game = findGame(current.gameId);
    if (!game?.leave) return endMatch(tx, current, userId);
    const seat = current.seats.indexOf(userId);
    await saveState(tx, game, current, game.leave(current.state, seat, random));
  }

  /** The seat of someone still in the match. Nobody can join during one, so members all have one. */
  async function requireSeat(tx: Tx, current: typeof match.$inferSelect, userId: string) {
    const members = await currentMembers(tx, current.roomCode);
    if (!members.some((member) => member.userId === userId)) {
      throw new Refusal(403, "You aren't in this match.");
    }
    return current.seats.indexOf(userId);
  }

  async function requireOtherMember(tx: Tx, code: string, userId: string, otherId: string) {
    const members = await currentMembers(tx, code);
    if (otherId === userId || !members.some((member) => member.userId === otherId)) {
      throw new Refusal(400, 'That player is not in the room.');
    }
  }

  /**
   * Swaps a request for one of the host's creations for a copy of it, so that changing or deleting
   * it later leaves the room as it is. Leaves any other value alone.
   */
  async function findCreation(tx: Tx, game: Game | undefined, userId: string, value: unknown) {
    if (typeof value !== 'object' || value === null) return value;
    const { creation: id } = value as { creation?: unknown };
    if (!game?.creations || typeof id !== 'string') return;
    const { name, problems } = game.creations;
    const [row] = await tx
      .select()
      .from(creation)
      .where(and(eq(creation.id, id), eq(creation.ownerId, userId), eq(creation.gameId, game.id)));
    if (!row) throw new Refusal(404, `That ${name} no longer exists.`);
    if (problems(row.data).length > 0) throw new Refusal(409, `That ${name} isn't finished yet.`);
    return toCreation(row);
  }

  return {
    get,
    open,

    async list(userId: string, gameId?: string): Promise<RoomLists> {
      const joined = await db
        .select({ code: roomMember.roomCode })
        .from(roomMember)
        .where(and(eq(roomMember.userId, userId), eq(roomMember.removed, false)));
      const mineCodes = new Set(joined.map((row) => row.code));
      const active = presence.activeRooms();
      const views = await load([...new Set([...mineCodes, ...active])]);
      const wanted = views.filter((view) => !gameId || view.gameId === gameId);
      return {
        mine: wanted.filter((view) => mineCodes.has(view.code)),
        open: wanted.filter(
          (view) =>
            view.isPublic &&
            !view.playing &&
            !mineCodes.has(view.code) &&
            view.players.length < view.maxPlayers,
        ),
        watchable: wanted.filter(
          (view) =>
            view.isPublic &&
            view.playing &&
            !view.paused &&
            !mineCodes.has(view.code) &&
            canWatch(view),
        ),
      };
    },

    async create(userId: string, gameId: string, isPublic: boolean) {
      if (!findGame(gameId)) throw new Refusal(400, "We don't have that game.");
      const code = newCode();
      await db.transaction(async (tx) => {
        await tx.insert(room).values({ code, gameId, hostId: userId, isPublic });
        await tx.insert(roomMember).values({ roomCode: code, userId });
      });
      return get(code, userId);
    },

    /** Joining a room you are already in is fine and changes nothing. */
    join: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        const [existing] = await tx.select().from(roomMember).where(memberRow(code, userId));
        if (existing?.removed) throw new Refusal(403, 'The host removed you from this room.');
        if (existing) return;
        if (await currentMatch(tx, code)) {
          throw new Refusal(409, 'A match is being played. Try again when it ends.');
        }
        const members = await currentMembers(tx, code);
        const game = findGame(locked.gameId);
        const options = readOptions(game?.options, locked.options);
        if (!game || members.length >= playerLimits(game, options).max) {
          throw new Refusal(409, 'This room is full.');
        }
        // The current time, not the transaction start, so waiting for the lock keeps the join order right.
        await tx
          .insert(roomMember)
          .values({ roomCode: code, userId, joinedAt: sql`clock_timestamp()` });
        await tx
          .delete(invitation)
          .where(and(eq(invitation.roomCode, code), eq(invitation.toId, userId)));
      }),

    /** The last player out deletes the room. A leaving host hands over to someone else. */
    leave: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        const left = await tx
          .delete(roomMember)
          .where(and(memberRow(code, userId), eq(roomMember.removed, false)))
          .returning();
        if (left.length === 0) return;
        await leaveMatch(tx, code, userId);
        const members = await currentMembers(tx, code);
        const next = members.find((m) => presence.isOnline(code, m.userId)) ?? members[0];
        if (!next) await tx.delete(room).where(eq(room.code, code));
        else if (locked.hostId === userId) {
          await tx.update(room).set({ hostId: next.userId }).where(eq(room.code, code));
        }
      }),

    /** Deletes the room for everyone. Only the results of its matches are kept. */
    close: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        // For everyone, also in games that carry on when someone leaves.
        const current = await currentMatch(tx, code);
        if (current) await endMatch(tx, current, userId);
        await tx.delete(room).where(eq(room.code, code));
      }),

    setPublic: (code: string, userId: string, isPublic: boolean) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        await tx.update(room).set({ isPublic }).where(eq(room.code, code));
      }),

    setSpectators: (code: string, userId: string, allowSpectators: boolean) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        await tx.update(room).set({ allowSpectators }).where(eq(room.code, code));
      }),

    /** One option at a time, so two quick changes can't undo each other. */
    setOption: (code: string, userId: string, id: string, value: unknown) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        const game = findGame(locked.gameId);
        const option = game?.options?.find((found) => found.id === id);
        const isMade = option?.type === 'choice' && option.creations;
        const found = isMade ? await findCreation(tx, game, userId, value) : value;
        const chosen = isMade && isCreation(found) ? found : option && readOption(option, found);
        if (!game || chosen === undefined) {
          throw new Refusal(400, "That isn't a choice in this game.");
        }
        if (await currentMatch(tx, code)) {
          throw new Refusal(409, "The rules can't change during a match.");
        }
        const options = { ...locked.options, [id]: chosen };
        const { max } = playerLimits(game, readOptions(game.options, options));
        const { length } = await currentMembers(tx, code);
        if (length > max) {
          throw new Refusal(409, `That only fits ${max} players, and ${length} are here.`);
        }
        await tx.update(room).set({ options }).where(eq(room.code, code));
        // They agreed to other rules.
        await clearReady(tx, code);
      }),

    setReady: (code: string, userId: string, ready: boolean) =>
      change(code, async (tx) => {
        if (await currentMatch(tx, code)) throw new Refusal(409, 'The match has already started.');
        const changed = await tx
          .update(roomMember)
          .set({ ready })
          .where(and(memberRow(code, userId), eq(roomMember.removed, false)))
          .returning();
        if (changed.length === 0) throw new Refusal(403, "You aren't in this room.");
      }),

    removePlayer: (code: string, userId: string, otherId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        await requireOtherMember(tx, code, userId, otherId);
        await tx.update(roomMember).set({ removed: true }).where(memberRow(code, otherId));
        await leaveMatch(tx, code, otherId);
      }),

    makeHost: (code: string, userId: string, otherId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        await requireOtherMember(tx, code, userId, otherId);
        await tx.update(room).set({ hostId: otherId }).where(eq(room.code, code));
      }),

    startMatch: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        const game = findGame(locked.gameId);
        if (!game) throw new Refusal(400, "We don't have that game.");
        if (await currentMatch(tx, code)) {
          throw new Refusal(409, 'A match is already being played.');
        }
        const members = await currentMembers(tx, code);
        const options = readOptions(game.options, locked.options);
        const { min } = playerLimits(game, options);
        if (members.length < min) {
          throw new Refusal(409, `This game needs at least ${min} players.`);
        }
        if (members.some((member) => !member.ready && member.userId !== userId)) {
          throw new Refusal(409, 'Not everyone is ready yet.');
        }
        await clearReady(tx, code);
        const state = game.setup(members.length, random, options);
        await tx.insert(match).values({
          id: randomUUID(),
          roomCode: code,
          gameId: game.id,
          gameVersion: game.version,
          // Shuffled, so the same person does not always go first.
          seats: random.shuffle(members.map((member) => member.userId)),
          state,
          clock: updateClock(null, game.countdowns?.(state) ?? [], Date.now()),
        });
      }),

    /** The match id stops a late click from counting in the next match. */
    move: (code: string, userId: string, matchId: string, input: unknown) =>
      change(code, async (tx, locked) => {
        const current = await currentMatch(tx, code);
        const game = findGame(locked.gameId);
        if (!current || !game || current.id !== matchId) {
          throw new Refusal(409, 'This match is over.');
        }
        const seat = await requireSeat(tx, current, userId);
        if (current.pausedAt) throw new Refusal(409, 'This game is paused.');
        try {
          await saveState(tx, game, current, playMove(game, current.state, seat, input, random));
          missed.delete(code);
        } catch (error) {
          if (error instanceof IllegalMove) throw new Refusal(409, error.message);
          throw error;
        }
      }),

    /** Moves the match on if the turn timer has run out. Returns whether it changed. */
    timeUp: (code: string) =>
      change(code, async (tx, locked) => {
        const current = await currentMatch(tx, code);
        const game = findGame(locked.gameId);
        if (!current || current.pausedAt || !game?.timeUp) return false;
        if (timeLeft(current.clock, Date.now()) !== 0) return false;
        // Nobody is playing, or the game is stuck. Going on would keep the database busy for nothing.
        const count = (missed.get(code) ?? 0) + 1;
        if (count > MISSED_TURNS * current.seats.length) {
          missed.delete(code);
          await pauseMatch(tx, current);
          return true;
        }
        missed.set(code, count);
        await saveState(tx, game, current, game.timeUp(current.state, random));
        return true;
      }),

    /** After a restart, so that nobody loses the time the server was away. */
    restartClock: (code: string) =>
      change(code, async (tx) => {
        const current = await currentMatch(tx, code);
        if (!current || current.pausedAt) return false;
        await matches.update(tx, current.id, { clock: startClock(current.clock, Date.now()) });
        return true;
      }),

    pause: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        const current = await requireMatch(tx, code);
        if (!current.pausedAt) await pauseMatch(tx, current);
      }),

    /** Everyone must have the room open, so nobody misses their turn. */
    resume: (code: string, userId: string) =>
      change(code, async (tx, locked) => {
        requireHost(locked, userId);
        const current = await requireMatch(tx, code);
        const members = await currentMembers(tx, code);
        if (!members.every((member) => presence.isOnline(code, member.userId))) {
          throw new Refusal(409, 'Everyone needs to be here to resume.');
        }
        // Resuming twice must not start the clock again.
        if (!current.pausedAt) return;
        const clock = startClock(current.clock, Date.now());
        await matches.update(tx, current.id, { pausedAt: null, clock });
      }),

    /** Any player may give up on a paused game, in case someone cannot come back. */
    endPaused: (code: string, userId: string) =>
      change(code, async (tx) => {
        const current = await requireMatch(tx, code);
        await requireSeat(tx, current, userId);
        if (!current.pausedAt) throw new Refusal(409, 'Only a paused game can be ended.');
        await endMatch(tx, current, null);
      }),

    /** Pauses the match if every player has gone. Returns whether it changed. */
    pauseIfEmpty: (code: string) =>
      change(code, async (tx) => {
        const current = await currentMatch(tx, code);
        if (!current || current.pausedAt) return false;
        const members = await currentMembers(tx, code);
        if (members.some((member) => presence.isOnline(code, member.userId))) return false;
        await pauseMatch(tx, current);
        return true;
      }),

    /** Keeps these rooms from being cleaned up for now. */
    async markUsed(codes: string[]) {
      if (codes.length === 0) return;
      await db.update(room).set({ usedAt: new Date() }).where(inArray(room.code, codes));
    },

    /** Rooms that nobody has opened for long enough to maybe be cleaned up. */
    async unusedRooms() {
      const rows = await db
        .select({ code: room.code })
        .from(room)
        .where(lt(room.usedAt, new Date(Date.now() - KEPT_MS)));
      return rows.map((row) => row.code);
    },

    /** Deletes the room if everyone has gone and there is no match to come back to. */
    closeIfEmpty: (code: string) =>
      change(code, async (tx) => {
        if (presence.activeRooms().includes(code) || (await currentMatch(tx, code))) return false;
        await tx.delete(room).where(eq(room.code, code));
        return true;
      }),

    /** Deletes the room if it is still unused. An unfinished match goes into the history. */
    closeIfUnused: (code: string) =>
      change(code, async (tx, locked) => {
        if (presence.activeRooms().includes(code)) return false;
        const current = await currentMatch(tx, code);
        const kept = current ? KEPT_IN_MATCH_MS : KEPT_MS;
        if (Date.now() - locked.usedAt.getTime() < kept) return false;
        if (current) await endMatch(tx, current, null);
        await tx.delete(room).where(eq(room.code, code));
        missed.delete(code);
        return true;
      }),

    /** Rooms with a match that is not paused. */
    async roomsInPlay() {
      const rows = await db
        .select({ code: match.roomCode })
        .from(match)
        .where(and(isNull(match.endedAt), isNull(match.pausedAt)));
      return rows.map((row) => row.code);
    },

    /** Hands the room to an online player if the host is away. Returns whether it changed. */
    replaceAwayHost: (code: string) =>
      change(code, async (tx, locked) => {
        if (presence.isOnline(code, locked.hostId)) return false;
        const members = await currentMembers(tx, code);
        const next = members.find((m) => presence.isOnline(code, m.userId));
        if (!next) return false;
        await tx.update(room).set({ hostId: next.userId }).where(eq(room.code, code));
        return true;
      }),
  };
}

export type RoomStore = ReturnType<typeof createRoomStore>;

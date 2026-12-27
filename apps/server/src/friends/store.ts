import type { FriendsView, Person, Relation } from '@vibey/protocol';
import { and, asc, desc, eq, gt, inArray, isNull, ne, or } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { newCode } from '../codes.ts';
import type { Database } from '../db/index.ts';
import {
  friendLink,
  friendship,
  invitation,
  match,
  result,
  resultPlayer,
  room,
  roomMember,
  user,
} from '../db/schema.ts';
import { Refusal } from '../http.ts';
import { PERSON, toPerson } from '../people.ts';

const INVITATION_MS = 24 * 60 * 60_000;
const MOST_RECENT = 12;
/** How many of the latest matches to look for them in. */
const RECENT_MATCHES = 20;

export function createFriendStore(db: Database) {
  const between = (a: string, b: string) =>
    or(
      and(eq(friendship.fromId, a), eq(friendship.toId, b)),
      and(eq(friendship.fromId, b), eq(friendship.toId, a)),
    );

  async function relation(userId: string, otherId: string): Promise<Relation> {
    if (userId === otherId) return 'self';
    const [row] = await db.select().from(friendship).where(between(userId, otherId));
    if (!row) return 'none';
    if (row.acceptedAt) return 'friends';
    return row.fromId === userId ? 'sent' : 'received';
  }

  async function havePlayed(userId: string, otherId: string) {
    const other = alias(resultPlayer, 'other');
    const rows = await db
      .select({ id: other.resultId })
      .from(resultPlayer)
      .innerJoin(other, eq(other.resultId, resultPlayer.resultId))
      .where(and(eq(resultPlayer.userId, userId), eq(other.userId, otherId)))
      .limit(1);
    return rows.length > 0;
  }

  /** Whether both are in the same room right now. */
  async function shareRoom(userId: string, otherId: string) {
    const other = alias(roomMember, 'other');
    const rows = await db
      .select({ code: other.roomCode })
      .from(roomMember)
      .innerJoin(other, eq(other.roomCode, roomMember.roomCode))
      .where(
        and(
          eq(roomMember.userId, userId),
          eq(roomMember.removed, false),
          eq(other.userId, otherId),
          eq(other.removed, false),
        ),
      )
      .limit(1);
    return rows.length > 0;
  }

  /** Makes a link the first time it is needed. */
  async function linkCodeOf(userId: string) {
    const find = () => db.select().from(friendLink).where(eq(friendLink.userId, userId));
    let [link] = await find();
    if (!link) {
      await db.insert(friendLink).values({ userId, code: newCode() }).onConflictDoNothing();
      [link] = await find();
    }
    return link?.code ?? '';
  }

  /** People from the latest matches, leaving out anyone in `known`. */
  async function recentPlayers(userId: string, known: Set<string>): Promise<Person[]> {
    const latest = await db
      .select({ id: result.id })
      .from(resultPlayer)
      .innerJoin(result, eq(result.id, resultPlayer.resultId))
      .where(eq(resultPlayer.userId, userId))
      .orderBy(desc(result.endedAt))
      .limit(RECENT_MATCHES);
    const rows = await db
      .select(PERSON)
      .from(resultPlayer)
      .innerJoin(result, eq(result.id, resultPlayer.resultId))
      .innerJoin(user, eq(user.id, resultPlayer.userId))
      .where(
        inArray(
          resultPlayer.resultId,
          latest.map(({ id }) => id),
        ),
      )
      .orderBy(desc(result.endedAt), asc(resultPlayer.seat));
    const people = new Map(rows.map((row) => [row.id, toPerson(row)]));
    return [...people.values()].filter(({ id }) => !known.has(id)).slice(0, MOST_RECENT);
  }

  async function invitationsFor(userId: string) {
    const rows = await db
      .select({ ...PERSON, code: room.code, gameId: room.gameId })
      .from(invitation)
      .innerJoin(room, eq(room.code, invitation.roomCode))
      .innerJoin(user, eq(user.id, invitation.fromId))
      .where(
        and(
          eq(invitation.toId, userId),
          gt(invitation.createdAt, new Date(Date.now() - INVITATION_MS)),
        ),
      )
      .orderBy(desc(invitation.createdAt));
    return rows.map(({ code, gameId, ...from }) => ({ code, gameId, from: toPerson(from) }));
  }

  return {
    relation,
    havePlayed,
    shareRoom,

    async view(userId: string): Promise<FriendsView> {
      const rows = await db
        .select({ ...PERSON, fromId: friendship.fromId, acceptedAt: friendship.acceptedAt })
        .from(friendship)
        .innerJoin(
          user,
          and(
            or(eq(user.id, friendship.fromId), eq(user.id, friendship.toId)),
            ne(user.id, userId),
          ),
        )
        .where(or(eq(friendship.fromId, userId), eq(friendship.toId, userId)))
        .orderBy(asc(user.name), asc(user.id));
      const people = (wanted: (row: (typeof rows)[number]) => boolean) =>
        rows.filter(wanted).map(toPerson);
      return {
        linkCode: await linkCodeOf(userId),
        friends: people((row) => row.acceptedAt !== null),
        received: people((row) => !row.acceptedAt && row.fromId !== userId),
        sent: people((row) => !row.acceptedAt && row.fromId === userId),
        recent: await recentPlayers(userId, new Set([userId, ...rows.map(({ id }) => id)])),
        invitations: await invitationsFor(userId),
      };
    },

    /** Whose friend link this is. */
    async byLink(code: string): Promise<Person> {
      const [found] = await db
        .select(PERSON)
        .from(friendLink)
        .innerJoin(user, eq(user.id, friendLink.userId))
        .where(eq(friendLink.code, code));
      if (!found) throw new Refusal(404, 'This friend link no longer works. Ask for a new one.');
      return toPerson(found);
    },

    /** The old link stops working. */
    async replaceLink(userId: string) {
      const code = newCode();
      await db
        .insert(friendLink)
        .values({ userId, code })
        .onConflictDoUpdate({ target: friendLink.userId, set: { code } });
    },

    /** Asks someone, or accepts if they had asked already. `mayAsk` is for using their link. */
    async request(userId: string, otherId: string, mayAsk = false) {
      if (userId === otherId) throw new Refusal(400, "You can't add yourself.");
      const accept = async () => {
        const accepted = await db
          .update(friendship)
          .set({ acceptedAt: new Date() })
          .where(
            and(
              eq(friendship.fromId, otherId),
              eq(friendship.toId, userId),
              isNull(friendship.acceptedAt),
            ),
          )
          .returning();
        return accepted.length > 0;
      };
      if (await accept()) return;
      const knows =
        mayAsk || (await shareRoom(userId, otherId)) || (await havePlayed(userId, otherId));
      if (!knows) throw new Refusal(403, 'You can only add people you have played with.');
      const added = await db
        .insert(friendship)
        .values({ fromId: userId, toId: otherId })
        .onConflictDoNothing()
        .returning();
      // They may have asked at the same moment.
      if (added.length === 0) await accept();
    },

    /** Ends a friendship, declines a request or takes one back. */
    async remove(userId: string, otherId: string) {
      await db.delete(friendship).where(between(userId, otherId));
      await db
        .delete(invitation)
        .where(
          or(
            and(eq(invitation.fromId, userId), eq(invitation.toId, otherId)),
            and(eq(invitation.fromId, otherId), eq(invitation.toId, userId)),
          ),
        );
    },

    async invite(userId: string, otherId: string, code: string) {
      if ((await relation(userId, otherId)) !== 'friends') {
        throw new Refusal(403, 'You can only invite friends.');
      }
      const members = await db.select().from(roomMember).where(eq(roomMember.roomCode, code));
      const memberOf = (id: string) => members.find((member) => member.userId === id);
      const me = memberOf(userId);
      if (!me || me.removed) throw new Refusal(403, "You aren't in this room.");
      const them = memberOf(otherId);
      if (them?.removed) throw new Refusal(409, 'The host removed them from this room.');
      if (them) throw new Refusal(409, 'They are already here.');
      const [playing] = await db
        .select({ id: match.id })
        .from(match)
        .where(and(eq(match.roomCode, code), isNull(match.endedAt)));
      if (playing) throw new Refusal(409, 'Nobody can join until this match ends.');
      await db
        .insert(invitation)
        .values({ roomCode: code, fromId: userId, toId: otherId })
        .onConflictDoUpdate({
          target: [invitation.roomCode, invitation.toId],
          set: { fromId: userId, createdAt: new Date() },
        });
    },

    async dismiss(userId: string, code: string) {
      await db
        .delete(invitation)
        .where(and(eq(invitation.roomCode, code), eq(invitation.toId, userId)));
    },
  };
}

export type FriendStore = ReturnType<typeof createFriendStore>;

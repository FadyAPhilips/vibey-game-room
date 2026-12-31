import { randomUUID } from 'node:crypto';
import { isAnimal, type Picture, photoOf } from '@vibey/avatars';
import type { Game } from '@vibey/engine';
import type { GameRecord, HeadToHead, MatchHistory, Outcome, Profile } from '@vibey/protocol';
import { and, desc, eq, getTableColumns, inArray, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Database, Tx } from '../db/index.ts';
import { photo, result, resultPlayer, user } from '../db/schema.ts';
import type { FriendStore } from '../friends/store.ts';
import { Refusal } from '../http.ts';
import { PERSON, toPerson } from '../people.ts';
import { isPhoto } from './photo.ts';

/** The same as when signing up. */
const LONGEST_NAME = 30;

/** Without line breaks and invisible characters, which could make a name look empty. */
function readPlayerName(input: string) {
  const name = input.replace(/[\p{C}\p{Z}]+/gu, ' ').trim();
  if (!name) throw new Refusal(400, 'Enter a name.');
  if (name.length > LONGEST_NAME) {
    throw new Refusal(400, `Use at most ${LONGEST_NAME} characters for your name.`);
  }
  return name;
}

const PAGE = 20;
/** What counts in the stats. */
const COUNTED: Outcome[] = ['won', 'lost', 'draw'];
/** Winners come first in a list of players. */
const RANK: Record<Outcome, number> = { won: 0, draw: 1, lost: 1, unfinished: 1, left: 2 };

const saveImage = (tx: Tx, userId: string, image: Picture) =>
  tx.update(user).set({ image, updatedAt: new Date() }).where(eq(user.id, userId));

export function createPlayerStore(db: Database, friends: FriendStore, games: Game[]) {
  /** Friends and people who have played together may see each other's matches. */
  const maySeeMatches = async (viewerId: string, id: string) =>
    viewerId === id ||
    (await friends.relation(viewerId, id)) === 'friends' ||
    (await friends.havePlayed(viewerId, id));

  async function recordsOf(userId: string): Promise<GameRecord[]> {
    const rows = await db
      .select({
        gameId: result.gameId,
        outcome: resultPlayer.outcome,
        score: resultPlayer.score,
        stats: resultPlayer.stats,
      })
      .from(resultPlayer)
      .innerJoin(result, eq(result.id, resultPlayer.resultId))
      .where(and(eq(resultPlayer.userId, userId), inArray(resultPlayer.outcome, COUNTED)));
    // In the order of the catalog, so the page doesn't move around.
    return games.flatMap((game) => {
      const played = rows.filter((row) => row.gameId === game.id);
      if (played.length === 0) return [];
      const count = (outcome: Outcome) => played.filter((row) => row.outcome === outcome).length;
      const scores = played.flatMap(({ score }) => (score === null ? [] : [score]));
      const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
      return {
        gameId: game.id,
        played: played.length,
        won: count('won'),
        drawn: count('draw'),
        score:
          scores.length > 0
            ? {
                best: game.lowestScoreWins ? Math.min(...scores) : Math.max(...scores),
                average: sum(scores) / scores.length,
              }
            : null,
        stats: (game.stats ?? []).flatMap(({ id, name, show }) => {
          const values = played.flatMap(({ stats }) => stats[id] ?? []);
          if (values.length === 0) return [];
          return { name, value: show === 'best' ? Math.max(...values) : sum(values) };
        }),
      };
    });
  }

  async function together(viewerId: string, id: string): Promise<HeadToHead[]> {
    if (viewerId === id) return [];
    const mine = alias(resultPlayer, 'mine');
    const rows = await db
      .select({ gameId: result.gameId, mine: mine.outcome, theirs: resultPlayer.outcome })
      .from(resultPlayer)
      .innerJoin(mine, eq(mine.resultId, resultPlayer.resultId))
      .innerJoin(result, eq(result.id, resultPlayer.resultId))
      .where(
        and(
          eq(resultPlayer.userId, id),
          eq(mine.userId, viewerId),
          inArray(mine.outcome, COUNTED),
          inArray(resultPlayer.outcome, COUNTED),
        ),
      );
    return games.flatMap((game) => {
      const played = rows.filter((row) => row.gameId === game.id);
      if (played.length === 0) return [];
      return {
        gameId: game.id,
        played: played.length,
        mine: played.filter((row) => row.mine === 'won').length,
        theirs: played.filter((row) => row.theirs === 'won').length,
      };
    });
  }

  return {
    async setPicture(userId: string, picture: unknown) {
      if (!isAnimal(picture)) throw new Refusal(400, "That picture doesn't exist.");
      await db.transaction(async (tx) => {
        await tx.delete(photo).where(eq(photo.userId, userId));
        await saveImage(tx, userId, picture);
      });
    },

    async setName(userId: string, input: string) {
      const name = readPlayerName(input);
      await db.update(user).set({ name, updatedAt: new Date() }).where(eq(user.id, userId));
    },

    /** Replaces the photo they had. */
    async setPhoto(userId: string, data: Buffer) {
      if (!isPhoto(data)) throw new Refusal(400, "That isn't a picture we can use.");
      const id = randomUUID();
      await db.transaction(async (tx) => {
        await tx
          .insert(photo)
          .values({ userId, id, data })
          .onConflictDoUpdate({ target: photo.userId, set: { id, data } });
        await saveImage(tx, userId, photoOf(id));
      });
    },

    async photo(id: string) {
      const [found] = await db.select().from(photo).where(eq(photo.id, id));
      if (!found) throw new Refusal(404, 'That picture no longer exists.');
      return found.data;
    },

    /** Strangers get the same answer as for a player who doesn't exist. */
    async profile(viewerId: string, id: string): Promise<Profile> {
      const [found] = await db.select().from(user).where(eq(user.id, id));
      const relation = await friends.relation(viewerId, id);
      const canSee = await maySeeMatches(viewerId, id);
      const isKnown = canSee || relation !== 'none' || (await friends.shareRoom(viewerId, id));
      if (!found || !isKnown) throw new Refusal(404, "We can't find that player.");
      return {
        ...toPerson(found),
        relation,
        details: canSee
          ? {
              joinedAt: found.createdAt.toISOString(),
              games: await recordsOf(id),
              together: await together(viewerId, id),
            }
          : null,
      };
    },

    /** A page of someone's matches, from before the last one already shown. */
    async history(viewerId: string, id: string, before?: Date): Promise<MatchHistory> {
      if (!(await maySeeMatches(viewerId, id))) {
        throw new Refusal(403, 'Only friends and people they have played with can see this.');
      }
      const { creation, ...columns } = getTableColumns(result);
      const found = await db
        .select({
          result: columns,
          outcome: resultPlayer.outcome,
          // Only whether there is one, as they are large.
          hasCreation: sql<boolean>`${creation} IS NOT NULL`,
        })
        .from(resultPlayer)
        .innerJoin(result, eq(result.id, resultPlayer.resultId))
        .where(and(eq(resultPlayer.userId, id), before && lt(result.endedAt, before)))
        .orderBy(desc(result.endedAt))
        .limit(PAGE + 1);
      const page = found.slice(0, PAGE);
      const ids = page.map((row) => row.result.id);
      const players = await db
        .select({
          ...PERSON,
          resultId: resultPlayer.resultId,
          outcome: resultPlayer.outcome,
          score: resultPlayer.score,
        })
        .from(resultPlayer)
        .innerJoin(user, eq(user.id, resultPlayer.userId))
        .where(inArray(resultPlayer.resultId, ids))
        .orderBy(resultPlayer.seat);
      return {
        hasMore: found.length > PAGE,
        matches: page.map(({ result: { id, gameId, endedAt, leftBy }, outcome, hasCreation }) => {
          const seated = players.filter((player) => player.resultId === id);
          const lowestFirst = games.find((game) => game.id === gameId)?.lowestScoreWins;
          const better = lowestFirst ? -1 : 1;
          return {
            id,
            gameId,
            endedAt: endedAt.toISOString(),
            outcome,
            leftBy: seated.find((player) => player.id === leftBy)?.name ?? null,
            canCopy: hasCreation && seated.some((player) => player.id === viewerId),
            players: seated
              .sort(
                (a, b) =>
                  RANK[a.outcome] - RANK[b.outcome] || better * ((b.score ?? 0) - (a.score ?? 0)),
              )
              .map((player) => ({
                ...toPerson(player),
                outcome: player.outcome,
                score: player.score,
              })),
          };
        }),
      };
    },
  };
}

export type PlayerStore = ReturnType<typeof createPlayerStore>;

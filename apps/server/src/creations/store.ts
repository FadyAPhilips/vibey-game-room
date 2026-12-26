import { randomUUID } from 'node:crypto';
import type { Creation, Game } from '@vibey/engine';
import { and, count, desc, eq } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { creation } from '../db/schema.ts';
import { Refusal } from '../http.ts';

const LONGEST_NAME = 40;
/** Per player and game, so nobody can fill the database. */
const MOST = 100;

type Row = typeof creation.$inferSelect;

export const toCreation = ({ id, name, data, updatedAt }: Row): Creation => ({
  id,
  name,
  data,
  savedAt: updatedAt.toISOString(),
});

/** What players have made for games, such as maps. Only their maker can see or change them. */
export function createCreationStore(db: Database, games: Game[]) {
  const mine = (id: string, userId: string) =>
    and(eq(creation.id, id), eq(creation.ownerId, userId));
  const madeFor = (gameId: string, userId: string) =>
    and(eq(creation.gameId, gameId), eq(creation.ownerId, userId));

  /** It may be unfinished, but must be something the game understands. */
  function check(gameId: string, name: string, input: unknown) {
    const kind = games.find((game) => game.id === gameId)?.creations;
    if (!kind) throw new Refusal(400, "You can't make anything for that game.");
    const trimmed = name.trim();
    if (!trimmed) throw new Refusal(400, `Give your ${kind.name} a name.`);
    if (trimmed.length > LONGEST_NAME) {
      throw new Refusal(400, `Use at most ${LONGEST_NAME} characters for the name.`);
    }
    const data = kind.parse(input);
    if (data === undefined) throw new Refusal(400, `That ${kind.name} can't be read.`);
    return { name: trimmed, data };
  }

  async function find(id: string, userId: string) {
    const [row] = await db.select().from(creation).where(mine(id, userId));
    if (!row) throw new Refusal(404, 'This no longer exists.');
    return row;
  }

  return {
    async list(userId: string, gameId: string) {
      const rows = await db
        .select()
        .from(creation)
        .where(madeFor(gameId, userId))
        .orderBy(desc(creation.updatedAt));
      return rows.map(toCreation);
    },

    get: async (id: string, userId: string) => toCreation(await find(id, userId)),

    async create(userId: string, gameId: string, name: string, data: unknown) {
      const checked = check(gameId, name, data);
      const [made] = await db
        .select({ total: count() })
        .from(creation)
        .where(madeFor(gameId, userId));
      if ((made?.total ?? 0) >= MOST) {
        throw new Refusal(409, `You can keep ${MOST}. Delete one to make room.`);
      }
      const [row] = await db
        .insert(creation)
        .values({ id: randomUUID(), ownerId: userId, gameId, ...checked })
        .returning();
      return toCreation(row as Row);
    },

    async save(id: string, userId: string, name: string, data: unknown) {
      const { gameId } = await find(id, userId);
      const [row] = await db
        .update(creation)
        .set({ ...check(gameId, name, data), updatedAt: new Date() })
        .where(mine(id, userId))
        .returning();
      if (!row) throw new Refusal(404, 'This no longer exists.');
      return toCreation(row);
    },

    /** Rooms and matches that use it have their own copy. */
    async remove(id: string, userId: string) {
      await db.delete(creation).where(mine(id, userId));
    },
  };
}

export type CreationStore = ReturnType<typeof createCreationStore>;

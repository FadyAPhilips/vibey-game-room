import { randomUUID } from 'node:crypto';
import type { Game, OptionData, Preset } from '@vibey/engine';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { preset } from '../db/schema.ts';
import { Refusal } from '../http.ts';
import { freeName, readName } from '../names.ts';

/** Per player and option, so nobody can fill the database. */
const MOST = 50;

type Row = typeof preset.$inferSelect;
const toPreset = ({ id, name, value }: Row): Preset => ({ id, name, value: value as OptionData });

/** Choices for one option that players saved to use again, such as decks. */
export function createPresetStore(db: Database, games: Game[]) {
  const mine = (id: string, userId: string) => and(eq(preset.id, id), eq(preset.ownerId, userId));
  const savedFor = (userId: string, gameId: string, optionId: string) =>
    and(eq(preset.ownerId, userId), eq(preset.gameId, gameId), eq(preset.optionId, optionId));
  const taken = (noun: string, name: string) =>
    new Refusal(409, `You already have a ${noun} called "${name}".`);

  function check(gameId: string, optionId: string, name: string, input: unknown) {
    const option = games
      .find((game) => game.id === gameId)
      ?.options?.find(({ id }) => id === optionId);
    const value = option?.type === 'data' ? option.parse(input) : undefined;
    if (option?.type !== 'data' || value === undefined) {
      throw new Refusal(400, "That can't be saved.");
    }
    return { name: readName(name, option.noun), value, noun: option.noun };
  }

  async function find(id: string, userId: string) {
    const [row] = await db.select().from(preset).where(mine(id, userId));
    if (!row) throw new Refusal(404, 'This no longer exists.');
    return row;
  }

  async function list(userId: string, gameId: string, optionId: string) {
    const rows = await db
      .select()
      .from(preset)
      .where(savedFor(userId, gameId, optionId))
      .orderBy(asc(preset.name));
    return rows.map(toPreset);
  }

  /** Refuses a name that is taken, unless it should replace that one. */
  async function add(
    userId: string,
    gameId: string,
    optionId: string,
    input: { name: string; value: unknown },
    replace: boolean,
  ) {
    const { name, value, noun } = check(gameId, optionId, input.name, input.value);
    const saved = savedFor(userId, gameId, optionId);
    if (replace) {
      const [replaced] = await db
        .update(preset)
        .set({ value, updatedAt: new Date() })
        .where(and(saved, eq(preset.name, name)))
        .returning();
      if (replaced) return toPreset(replaced);
    }
    const [kept] = await db.select({ total: count() }).from(preset).where(saved);
    if ((kept?.total ?? 0) >= MOST) {
      throw new Refusal(409, `You can keep ${MOST}. Delete one to make room.`);
    }
    const insert = db
      .insert(preset)
      .values({ id: randomUUID(), ownerId: userId, gameId, optionId, name, value });
    // Two quick clicks can both get here.
    const [row] = await (replace
      ? insert.onConflictDoUpdate({
          target: [preset.ownerId, preset.gameId, preset.optionId, preset.name],
          set: { value, updatedAt: new Date() },
        })
      : insert.onConflictDoNothing()
    ).returning();
    if (!row) throw taken(noun, name);
    return toPreset(row);
  }

  return {
    list,
    get: async (id: string, userId: string) => toPreset(await find(id, userId)),

    create: (userId: string, gameId: string, optionId: string, name: string, value: unknown) =>
      add(userId, gameId, optionId, { name, value }, false),

    /** Replaces the one with the same name. */
    save: (userId: string, gameId: string, optionId: string, name: string, value: unknown) =>
      add(userId, gameId, optionId, { name, value }, true),

    /** Adds a number to the name if they have one called that already. */
    async copy(userId: string, gameId: string, optionId: string, name: string, value: unknown) {
      const names = (await list(userId, gameId, optionId)).map((other) => other.name);
      return add(userId, gameId, optionId, { name: freeName(name, names), value }, false);
    },

    /** Changes one they saved, which can include its name. */
    async change(id: string, userId: string, newName: string, input: unknown) {
      const { gameId, optionId } = await find(id, userId);
      const { name, value, noun } = check(gameId, optionId, newName, input);
      const [other] = await db
        .select({ id: preset.id })
        .from(preset)
        .where(and(savedFor(userId, gameId, optionId), eq(preset.name, name), ne(preset.id, id)));
      if (other) throw taken(noun, name);
      const [row] = await db
        .update(preset)
        .set({ name, value, updatedAt: new Date() })
        .where(mine(id, userId))
        .returning();
      if (!row) throw new Refusal(404, 'This no longer exists.');
      return toPreset(row);
    },

    /** Rooms that use it have their own copy. */
    async remove(userId: string, id: string) {
      await db.delete(preset).where(mine(id, userId));
    },
  };
}

export type PresetStore = ReturnType<typeof createPresetStore>;

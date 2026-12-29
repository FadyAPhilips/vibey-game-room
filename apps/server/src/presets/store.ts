import { randomUUID } from 'node:crypto';
import type { Game, OptionData, Preset } from '@vibey/engine';
import { and, asc, count, eq } from 'drizzle-orm';
import type { Database } from '../db/index.ts';
import { preset } from '../db/schema.ts';
import { Refusal } from '../http.ts';

const LONGEST_NAME = 40;
/** Per player and option, so nobody can fill the database. */
const MOST = 50;

type Row = typeof preset.$inferSelect;
const toPreset = ({ id, name, value }: Row): Preset => ({ id, name, value: value as OptionData });

/** Choices for one option that players saved to use again, such as decks. Only they see theirs. */
export function createPresetStore(db: Database, games: Game[]) {
  const savedFor = (userId: string, gameId: string, optionId: string) =>
    and(eq(preset.ownerId, userId), eq(preset.gameId, gameId), eq(preset.optionId, optionId));

  return {
    async list(userId: string, gameId: string, optionId: string) {
      const rows = await db
        .select()
        .from(preset)
        .where(savedFor(userId, gameId, optionId))
        .orderBy(asc(preset.name));
      return rows.map(toPreset);
    },

    /** Replaces the one with the same name. */
    async save(userId: string, gameId: string, optionId: string, name: string, input: unknown) {
      const option = games
        .find((game) => game.id === gameId)
        ?.options?.find(({ id }) => id === optionId);
      const value = option?.type === 'data' ? option.parse(input) : undefined;
      if (value === undefined) throw new Refusal(400, "That can't be saved.");
      const trimmed = name.trim();
      if (!trimmed) throw new Refusal(400, 'Give it a name.');
      if (trimmed.length > LONGEST_NAME) {
        throw new Refusal(400, `Use at most ${LONGEST_NAME} characters for the name.`);
      }
      const mine = savedFor(userId, gameId, optionId);
      const [replaced] = await db
        .update(preset)
        .set({ value, updatedAt: new Date() })
        .where(and(mine, eq(preset.name, trimmed)))
        .returning();
      if (replaced) return toPreset(replaced);
      const [saved] = await db.select({ total: count() }).from(preset).where(mine);
      if ((saved?.total ?? 0) >= MOST) {
        throw new Refusal(409, `You can keep ${MOST}. Delete one to make room.`);
      }
      const [row] = await db
        .insert(preset)
        .values({ id: randomUUID(), ownerId: userId, gameId, optionId, name: trimmed, value })
        // Two quick clicks can both get here.
        .onConflictDoUpdate({
          target: [preset.ownerId, preset.gameId, preset.optionId, preset.name],
          set: { value, updatedAt: new Date() },
        })
        .returning();
      return toPreset(row as Row);
    },

    /** Rooms that use it have their own copy. */
    async remove(userId: string, id: string) {
      await db.delete(preset).where(and(eq(preset.id, id), eq(preset.ownerId, userId)));
    },
  };
}

export type PresetStore = ReturnType<typeof createPresetStore>;

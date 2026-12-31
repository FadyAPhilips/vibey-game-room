import type { Shared } from '@vibey/protocol';
import { eq, sql } from 'drizzle-orm';
import { newCode } from '../codes.ts';
import type { CreationStore } from '../creations/store.ts';
import type { Database } from '../db/index.ts';
import { creation, preset, share, user } from '../db/schema.ts';
import { Refusal } from '../http.ts';
import type { PresetStore } from '../presets/store.ts';

/** What someone wants to share, by id. */
export interface Thing {
  kind: 'creation' | 'preset';
  id: string;
}

/** Links to what players made or saved. Whoever has the link can see the latest version and copy it. */
export function createShareStore(db: Database, creations: CreationStore, presets: PresetStore) {
  const columnFor = ({ kind }: Thing) => (kind === 'creation' ? share.creationId : share.presetId);

  /** Refuses if it isn't theirs. */
  const requireOwn = ({ kind, id }: Thing, userId: string) =>
    kind === 'creation' ? creations.get(id, userId) : presets.get(id, userId);

  async function find(code: string) {
    const [row] = await db
      .select({ creation, preset, by: user.name, ownerId: user.id })
      .from(share)
      .leftJoin(creation, eq(creation.id, share.creationId))
      .leftJoin(preset, eq(preset.id, share.presetId))
      .innerJoin(user, eq(user.id, sql`coalesce(${creation.ownerId}, ${preset.ownerId})`))
      .where(eq(share.code, code));
    if (!row) throw new Refusal(404, 'This link no longer works. Ask for a new one.');
    return row;
  }

  return {
    /** The link is the same every time, until they stop sharing. */
    async start(thing: Thing, userId: string) {
      await requireOwn(thing, userId);
      const { kind, id } = thing;
      await db
        .insert(share)
        .values({ code: newCode(), [kind === 'creation' ? 'creationId' : 'presetId']: id })
        .onConflictDoNothing();
      const [row] = await db
        .select()
        .from(share)
        .where(eq(columnFor(thing), id));
      if (!row) throw new Refusal(404, 'This no longer exists.');
      return { code: row.code };
    },

    /** Copies that others made stay theirs. */
    async stop(thing: Thing, userId: string) {
      await requireOwn(thing, userId);
      await db.delete(share).where(eq(columnFor(thing), thing.id));
    },

    async open(code: string, userId: string): Promise<Shared> {
      const { creation: made, preset: saved, by, ownerId } = await find(code);
      const isMine = ownerId === userId;
      if (made) {
        const { id, gameId, name, data } = made;
        return { gameId, optionId: null, name, data, by, mine: isMine ? id : null };
      }
      const { id, gameId, optionId, name, value } = saved as NonNullable<typeof saved>;
      return { gameId, optionId, name, data: value, by, mine: isMine ? id : null };
    },

    /** Gives them their own copy, and returns its id. */
    async copy(code: string, userId: string) {
      const { creation: made, preset: saved } = await find(code);
      if (made) {
        const { id } = await creations.copy(userId, made.gameId, made.name, made.data);
        return { id };
      }
      const { gameId, optionId, name, value } = saved as NonNullable<typeof saved>;
      const { id } = await presets.copy(userId, gameId, optionId, name, value);
      return { id };
    },
  };
}

export type ShareStore = ReturnType<typeof createShareStore>;

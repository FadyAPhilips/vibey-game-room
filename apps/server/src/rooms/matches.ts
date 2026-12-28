import { and, desc, eq, getTableColumns, isNull, type SQL, sql } from 'drizzle-orm';
import type { Database, Tx } from '../db/index.ts';
import { match } from '../db/schema.ts';

type Match = typeof match.$inferSelect;

/** Plenty for every match being played at once. */
const MOST_KEPT = 200;

const { state: _state, ...withoutState } = getTableColumns(match);
/** Postgres gives a row another one of these whenever it changes. */
const revision = sql<string>`${match}.xmin::text`;

/**
 * Reads and saves matches. The state is by far the largest part of the database, and what we may
 * read from it each month is limited, so the latest ones are remembered. The database still decides
 * whether they are up to date.
 */
export function createMatches(db: Database) {
  /** As text, so that nobody can change what is remembered. The latest used are last. */
  const known = new Map<string, { revision: string; state: string }>();

  function remember(id: string, latest: string, state: unknown) {
    known.delete(id);
    known.set(id, { revision: latest, state: JSON.stringify(state) });
    const [oldest] = known.keys();
    if (known.size > MOST_KEPT && oldest) known.delete(oldest);
  }

  async function find(from: Database | Tx, where: SQL | undefined): Promise<Match | undefined> {
    const [row] = await from
      .select({ ...withoutState, revision })
      .from(match)
      .where(where)
      .orderBy(desc(match.startedAt))
      .limit(1);
    if (!row) return;
    const { revision: latest, ...rest } = row;
    const found = known.get(row.id);
    if (found?.revision === latest) return { ...rest, state: JSON.parse(found.state) };
    const [full] = await from
      .select({ ...getTableColumns(match), revision })
      .from(match)
      .where(eq(match.id, row.id));
    if (!full) return;
    const { revision: read, ...whole } = full;
    remember(whole.id, read, whole.state);
    return whole;
  }

  return {
    latest: (code: string) => find(db, eq(match.roomCode, code)),
    current: (tx: Tx, code: string) =>
      find(tx, and(eq(match.roomCode, code), isNull(match.endedAt))),

    async update(tx: Tx, id: string, values: Partial<typeof match.$inferInsert>) {
      const [saved] = await tx
        .update(match)
        .set(values)
        .where(eq(match.id, id))
        .returning({ revision });
      // If this transaction fails, the database never has this revision, so it is read again.
      if (saved && values.state !== undefined) remember(id, saved.revision, values.state);
    },
  };
}

import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as schema from './schema.ts';

export const SLOWEST_QUERY_MS = 30_000;

export function openDatabase(url: string) {
  const db = drizzle({
    connection: {
      connectionString: url,
      connectionTimeoutMillis: 10_000,
      // For when the database never answers. It stops slow queries itself: see migrate.ts.
      query_timeout: SLOWEST_QUERY_MS + 5000,
    },
    schema,
  });
  // The database may close connections nobody is using. Without this, that would stop the server.
  db.$client.on('error', (error) => console.error('Lost a database connection', error.message));
  return db;
}

export type Database = ReturnType<typeof openDatabase>;

export async function migrateDatabase(db: Database) {
  const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
  await migrate(db, { migrationsFolder });
}

/** A transaction: its changes are all saved, or none are. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];

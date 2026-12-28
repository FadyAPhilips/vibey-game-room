import { sql } from 'drizzle-orm';
import { loadConfig } from '../config.ts';
import { migrateDatabase, openDatabase, SLOWEST_QUERY_MS } from './index.ts';

const db = openDatabase(loadConfig().databaseUrl);
await migrateDatabase(db);
// The database then stops queries that take too long, and transactions that were left open. It is a
// setting of our user, because Neon's connection pooler refuses it from the server itself.
for (const name of ['statement_timeout', 'idle_in_transaction_session_timeout']) {
  await db.execute(sql.raw(`ALTER ROLE CURRENT_USER SET ${name} = ${SLOWEST_QUERY_MS}`));
}
await db.$client.end();
console.log('Database is up to date.');

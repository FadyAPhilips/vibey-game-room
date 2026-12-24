import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import * as schema from './schema.ts';

export function openDatabase(url: string) {
  return drizzle(url, { schema });
}

export type Database = ReturnType<typeof openDatabase>;

export async function migrateDatabase(db: Database) {
  const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));
  await migrate(db, { migrationsFolder });
}

import pg from 'pg';
import { migrateDatabase, openDatabase } from '../src/db/index.ts';

/** Empties a test database by creating it again. Never touches your development data. */
export async function recreateDatabase(url: string) {
  const name = new URL(url).pathname.slice(1);
  if (!/^gameroom_\w+$/.test(name)) throw new Error(`${name} is not a test database.`);
  const admin = new URL(url);
  admin.pathname = '/gameroom';
  const client = new pg.Client(admin.href);
  try {
    await client.connect();
  } catch (cause) {
    throw new Error('Tests need the local database. Start it with "npm run db:up".', { cause });
  }
  await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await client.query(`CREATE DATABASE ${name}`);
  await client.end();

  const db = openDatabase(url);
  await migrateDatabase(db);
  await db.$client.end();
}

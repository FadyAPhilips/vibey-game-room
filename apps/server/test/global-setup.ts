import pg from 'pg';
import { migrateDatabase, openDatabase } from '../src/db/index.ts';
import { TEST_DATABASE_URL } from './test-config.ts';

/** Recreates the test database, so tests never touch your development data. */
export default async function setup() {
  const admin = new URL(TEST_DATABASE_URL);
  admin.pathname = '/gameroom';
  const client = new pg.Client(admin.href);
  try {
    await client.connect();
  } catch (cause) {
    throw new Error('Tests need the local database. Start it with "npm run db:up".', { cause });
  }
  await client.query('DROP DATABASE IF EXISTS gameroom_test WITH (FORCE)');
  await client.query('CREATE DATABASE gameroom_test');
  await client.end();

  const db = openDatabase(TEST_DATABASE_URL);
  await migrateDatabase(db);
  await db.$client.end();
}

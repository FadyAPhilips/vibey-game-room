import { loadConfig } from '../config.ts';
import { migrateDatabase, openDatabase } from './index.ts';

const db = openDatabase(loadConfig().databaseUrl);
await migrateDatabase(db);
await db.$client.end();
console.log('Database is up to date.');

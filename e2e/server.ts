import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from '../apps/server/src/server.ts';
import { recreateDatabase } from '../apps/server/test/recreate-database.ts';
import { APP_URL, DATABASE_URL, MAIL_FOLDER, PORT } from './settings.ts';

/** The real server with the built web app, as it runs online, on an empty database of its own. */
await recreateDatabase(DATABASE_URL);
await rm(MAIL_FOLDER, { recursive: true, force: true });
await mkdir(MAIL_FOLDER);
createServer({
  databaseUrl: DATABASE_URL,
  port: PORT,
  appUrl: APP_URL,
  authSecret: 'only-used-by-automated-tests-0123456789',
  sendMail: ({ to, text }) => writeFile(join(MAIL_FOLDER, to), text),
  isLeaked: async (password) => password === 'password123456',
  webFolder: 'apps/web/dist',
}).http.listen(PORT);

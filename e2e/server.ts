import { createServer } from '../apps/server/src/server.ts';
import { recreateDatabase } from '../apps/server/test/recreate-database.ts';
import { APP_URL, DATABASE_URL, PORT } from './settings.ts';

/** The real server with the built web app, as it runs online, on an empty database of its own. */
await recreateDatabase(DATABASE_URL);
createServer({
  databaseUrl: DATABASE_URL,
  port: PORT,
  appUrl: APP_URL,
  authSecret: 'only-used-by-automated-tests-0123456789',
  webFolder: 'apps/web/dist',
}).http.listen(PORT);

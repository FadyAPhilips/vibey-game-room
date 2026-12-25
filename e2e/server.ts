import { createServer } from '../apps/server/src/server.ts';
import { recreateDatabase } from '../apps/server/test/recreate-database.ts';
import { APP_URL, SERVER_PORT } from './settings.ts';

/** The real server, on an empty database of its own. */
const databaseUrl = 'postgres://gameroom:gameroom@localhost:5433/gameroom_e2e';
await recreateDatabase(databaseUrl);
createServer({
  databaseUrl,
  port: SERVER_PORT,
  appUrl: APP_URL,
  authSecret: 'only-used-by-automated-tests-0123456789',
}).http.listen(SERVER_PORT);

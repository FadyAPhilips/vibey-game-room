import { loadConfig } from './config.ts';
import { createServer } from './server.ts';

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const config = loadConfig();
const server = createServer(config);

server.http.listen(config.port, () => {
  console.log(`Server ready on port ${config.port}. Open ${config.appUrl}`);
  server.continueMatches().catch((error) => console.error('Could not continue matches', error));
});

// Not at once, so that everyone is back in the rooms they had open. Not more often, because it wakes
// the database, which only has so many free hours.
const cleaning = [setTimeout(server.cleanUp, 10 * MINUTE_MS), setInterval(server.cleanUp, DAY_MS)];

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    for (const timer of cleaning) clearTimeout(timer);
    server.close().finally(() => process.exit(0));
  });
}

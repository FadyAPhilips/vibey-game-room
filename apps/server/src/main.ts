import { loadConfig } from './config.ts';
import { createServer } from './server.ts';

const HOUR_MS = 60 * 60 * 1000;

const config = loadConfig();
const server = createServer(config);

server.http.listen(config.port, () => {
  console.log(`Server ready on port ${config.port}. Open ${config.appUrl}`);
  server.continueMatches().catch((error) => console.error('Could not continue matches', error));
});

const cleaning = setInterval(server.cleanUp, HOUR_MS);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(cleaning);
    server.close().finally(() => process.exit(0));
  });
}

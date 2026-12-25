import { loadConfig } from './config.ts';
import { createServer } from './server.ts';

const config = loadConfig();
const server = createServer(config);

server.http.listen(config.port, () => {
  console.log(`Server ready on port ${config.port}. Open ${config.appUrl}`);
  server.pauseAbandoned().catch((error) => console.error('Could not check matches', error));
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close().finally(() => process.exit(0)));
}

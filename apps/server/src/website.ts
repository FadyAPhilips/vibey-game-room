import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { compress } from 'hono/compress';
import { secureHeaders } from 'hono/secure-headers';

/** The built web app. In development, Vite serves it instead. */
export function website(folder: string) {
  const app = new Hono();
  app.use(secureHeaders());
  app.use(compress());

  // Their names change whenever their contents do.
  app.use(
    '/assets/*',
    serveStatic({
      root: folder,
      onFound: (_path, c) => c.header('cache-control', 'public, max-age=31536000, immutable'),
    }),
  );
  app.all('/assets/*', (c) => c.notFound());
  app.all('/api/*', (c) => c.json({ message: 'Not found.' }, 404));

  // Every other address is a page, which the web app picks for itself.
  app.get(
    '*',
    serveStatic({
      root: folder,
      path: 'index.html',
      onFound: (_path, c) => c.header('cache-control', 'no-cache'),
    }),
  );
  return app;
}

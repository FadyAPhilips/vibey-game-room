import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, fileURLToPath(new URL('../..', import.meta.url)), '');
  const appUrl = new URL(env.APP_URL || 'http://localhost:5173');
  const server = `http://localhost:${env.PORT || 3001}`;
  return {
    plugins: [react()],
    server: {
      port: Number(appUrl.port),
      // The address must match APP_URL, so fail instead of picking another port.
      strictPort: true,
      proxy: {
        '/api': server,
        '/socket.io': { target: server, ws: true },
      },
    },
  };
});

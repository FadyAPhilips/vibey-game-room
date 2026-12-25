import type { AddressInfo } from 'node:net';
import type { ClientToServer, RoomView, ServerToClient } from '@vibey/protocol';
import { io, type Socket } from 'socket.io-client';
import type { createServer } from '../src/server.ts';
import { testConfig } from './test-config.ts';

export async function listen(server: ReturnType<typeof createServer>) {
  await new Promise<void>((resolve) => server.http.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.http.address() as AddressInfo).port}`;
}

export const cookieFrom = (res: Response) =>
  res.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ');

let players = 0;

/** Signs up a new player and returns ways to act as them. */
export async function newPlayer(base: string, name: string) {
  const origin = testConfig.appUrl;
  const signUp = await fetch(`${base}/api/auth/sign-up/email`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: JSON.stringify({
      name,
      email: `${name}-${process.pid}-${++players}@example.com`,
      password: 'correct-horse-battery',
    }),
  });
  const cookie = cookieFrom(signUp);
  const id: string = (await signUp.json()).user.id;

  return {
    id,
    cookie,
    get: (path: string) => fetch(`${base}/api/rooms${path}`, { headers: { cookie } }),
    post: (path: string, body: unknown = {}) =>
      fetch(`${base}/api/rooms${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, cookie },
        body: JSON.stringify(body),
      }),
    async watch(code: string, server = base) {
      const socket: Socket<ServerToClient, ClientToServer> = io(server, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        extraHeaders: { origin, cookie },
      });
      const watcher = {
        latest: undefined as RoomView | undefined,
        removed: false,
        allowed: false,
        close: () => socket.disconnect(),
      };
      socket.on('room', (room) => {
        watcher.latest = room;
      });
      socket.on('removed', () => {
        watcher.removed = true;
      });
      watcher.allowed = await socket.timeout(3000).emitWithAck('watch', code);
      return watcher;
    },
  };
}

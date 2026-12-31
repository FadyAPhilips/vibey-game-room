import type { AddressInfo } from 'node:net';
import type { ChatMessage, ClientToServer, RoomView, ServerToClient } from '@vibey/protocol';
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
  const get = (path: string) => fetch(`${base}/api${path}`, { headers: { cookie } });
  const post = (path: string, body: unknown = {}) =>
    fetch(`${base}/api${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, cookie },
      body: JSON.stringify(body),
    });

  return {
    id,
    cookie,
    get: (path: string) => get(`/rooms${path}`),
    post: (path: string, body?: unknown) => post(`/rooms${path}`, body),
    /** Joins a room, ready to play. */
    async enter(code: string) {
      await post(`/rooms/${code}/join`);
      return post(`/rooms/${code}/ready`, { ready: true });
    },
    setName: (name: unknown) => post('/players/name', { name }),
    updateUser: (body: unknown) => post('/auth/update-user', body),
    setPicture: (picture: unknown) => post('/players/picture', { picture }),
    setPhoto: (photo: Uint8Array<ArrayBuffer>) =>
      fetch(`${base}/api/players/photo`, {
        method: 'POST',
        headers: { origin, cookie },
        body: photo,
      }),
    players: { get: (path: string) => get(`/players/${path}`) },
    friends: {
      get: (path = '') => get(`/friends${path}`),
      post: (path: string, body?: unknown) => post(`/friends${path}`, body),
    },
    /** For what the player has made, such as maps. */
    made: {
      get: (path = '') => get(`/creations${path}`),
      post: (path: string, body?: unknown) => post(`/creations${path}`, body),
    },
    /** For choices that the player saved, such as decks. */
    presets: {
      get: (path = '') => get(`/presets${path}`),
      post: (path: string, body?: unknown) => post(`/presets${path}`, body),
    },
    shares: {
      get: (code: string) => get(`/shares/${code}`),
      post: (path = '', body?: unknown) => post(`/shares${path}`, body),
    },
    async watch(code: string, server = base, how: 'watch' | 'spectate' = 'watch') {
      const socket: Socket<ServerToClient, ClientToServer> = io(server, {
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
        extraHeaders: { origin, cookie },
      });
      const watcher = {
        latest: undefined as RoomView | undefined,
        chat: [] as ChatMessage[],
        /** Writes a message, and returns what went wrong. */
        say: (message: unknown): Promise<string | null> =>
          socket.timeout(3000).emitWithAck('say', message as Omit<ChatMessage, 'id' | 'playerId'>),
        /** How often the server said that friends or invitations changed. */
        friendChanges: 0,
        removed: false,
        allowed: false,
        close: () => socket.disconnect(),
        connected: () => socket.connected,
      };
      socket.on('room', (room) => {
        watcher.latest = room;
      });
      socket.on('chat', (added, isAll) => {
        watcher.chat = isAll ? added : [...watcher.chat, ...added];
      });
      socket.on('friends', () => {
        watcher.friendChanges++;
      });
      socket.on('removed', () => {
        watcher.removed = true;
      });
      watcher.allowed = await socket.timeout(3000).emitWithAck(how, code);
      return watcher;
    },
    spectate(code: string, server = base) {
      return this.watch(code, server, 'spectate');
    },
  };
}

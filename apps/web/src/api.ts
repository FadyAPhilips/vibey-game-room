import type { Animal } from '@vibey/avatars';
import type { Creation, RoomLists, RoomView } from '@vibey/protocol';

export class ApiError extends Error {}

async function request<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Could not reach the game server.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    throw new ApiError(data?.message ?? 'Something went wrong. Try again.');
  }
  return data;
}

export const messageFrom = (error: unknown) =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

export const players = {
  setPicture: (picture: Animal) => request('/players/picture', { picture }),
};

export const creations = {
  list: (gameId: string) => request<Creation[]>(`/creations?game=${encodeURIComponent(gameId)}`),
  get: (id: string) => request<Creation>(`/creations/${encodeURIComponent(id)}`),
  create: (gameId: string, name: string, data: unknown) =>
    request<Creation>('/creations', { gameId, name, data }),
  save: (id: string, name: string, data: unknown) =>
    request<Creation>(`/creations/${id}`, { name, data }),
  remove: (id: string) => request(`/creations/${id}/delete`, {}),
};

/** A creation is chosen by its id, and the server gives the room a copy. */
export type OptionChoice = boolean | number | { creation: string };

export const rooms = {
  list: (gameId?: string) =>
    request<RoomLists>(gameId ? `/rooms?game=${encodeURIComponent(gameId)}` : '/rooms'),
  create: (gameId: string, isPublic: boolean) => request<RoomView>('/rooms', { gameId, isPublic }),
  get: (code: string) => request<RoomView>(`/rooms/${encodeURIComponent(code)}`),
  join: (code: string) => request<RoomView>(`/rooms/${encodeURIComponent(code)}/join`, {}),
  leave: (code: string) => request(`/rooms/${code}/leave`, {}),
  close: (code: string) => request(`/rooms/${code}/close`, {}),
  setPublic: (code: string, isPublic: boolean) =>
    request(`/rooms/${code}/visibility`, { isPublic }),
  setOption: (code: string, id: string, value: OptionChoice) =>
    request(`/rooms/${code}/options`, { id, value }),
  removePlayer: (code: string, playerId: string) => request(`/rooms/${code}/remove`, { playerId }),
  makeHost: (code: string, playerId: string) => request(`/rooms/${code}/host`, { playerId }),
  start: (code: string) => request(`/rooms/${code}/start`, {}),
  pause: (code: string) => request(`/rooms/${code}/pause`, {}),
  resume: (code: string) => request(`/rooms/${code}/resume`, {}),
  endPaused: (code: string) => request(`/rooms/${code}/end`, {}),
  move: (code: string, matchId: string, move: unknown) =>
    request(`/rooms/${code}/move`, { matchId, move }),
};

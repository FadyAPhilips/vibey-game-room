import type { RoomLists, RoomView } from '@vibey/protocol';

export class ApiError extends Error {}

async function request<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/rooms${path}`, {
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

export const rooms = {
  list: (gameId?: string) =>
    request<RoomLists>(gameId ? `?game=${encodeURIComponent(gameId)}` : ''),
  create: (gameId: string, isPublic: boolean) => request<RoomView>('', { gameId, isPublic }),
  get: (code: string) => request<RoomView>(`/${encodeURIComponent(code)}`),
  join: (code: string) => request<RoomView>(`/${encodeURIComponent(code)}/join`, {}),
  leave: (code: string) => request(`/${code}/leave`, {}),
  close: (code: string) => request(`/${code}/close`, {}),
  setPublic: (code: string, isPublic: boolean) => request(`/${code}/visibility`, { isPublic }),
  setOption: (code: string, id: string, value: boolean | number) =>
    request(`/${code}/options`, { id, value }),
  removePlayer: (code: string, playerId: string) => request(`/${code}/remove`, { playerId }),
  makeHost: (code: string, playerId: string) => request(`/${code}/host`, { playerId }),
  start: (code: string) => request(`/${code}/start`, {}),
  pause: (code: string) => request(`/${code}/pause`, {}),
  resume: (code: string) => request(`/${code}/resume`, {}),
  endPaused: (code: string) => request(`/${code}/end`, {}),
  move: (code: string, matchId: string, move: unknown) =>
    request(`/${code}/move`, { matchId, move }),
};

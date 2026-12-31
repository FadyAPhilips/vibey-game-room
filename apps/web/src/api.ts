import type { Animal } from '@vibey/avatars';
import type { OptionData, Preset } from '@vibey/engine';
import type {
  Creation,
  FriendsView,
  MatchHistory,
  Person,
  Profile,
  RoomLists,
  RoomView,
  Shared,
} from '@vibey/protocol';

export class ApiError extends Error {}

/** Sends a photo as it is, and anything else as JSON. */
async function request<T>(path: string, body?: unknown): Promise<T> {
  const isFile = body instanceof Blob;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined || isFile ? {} : { 'content-type': 'application/json' },
      body: body === undefined || isFile ? body : JSON.stringify(body),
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
  setName: (name: string) => request('/players/name', { name }),
  setPicture: (picture: Animal) => request('/players/picture', { picture }),
  setPhoto: (photo: Blob) => request('/players/photo', photo),
  profile: (id: string) => request<Profile>(`/players/${encodeURIComponent(id)}`),
  /** A page of matches, from before the time the last one shown ended. */
  matches: (id: string, before?: string) =>
    request<MatchHistory>(
      `/players/${encodeURIComponent(id)}/matches${before ? `?before=${encodeURIComponent(before)}` : ''}`,
    ),
};

export const friends = {
  view: () => request<FriendsView>('/friends'),
  byLink: (code: string) => request<Person>(`/friends/link/${encodeURIComponent(code)}`),
  replaceLink: () => request('/friends/link', {}),
  /** Also accepts, if they had asked first. */
  request: (playerId: string) => request('/friends/request', { playerId }),
  requestByLink: (code: string) => request('/friends/request', { code }),
  /** Also declines a request, or takes one back. */
  remove: (playerId: string) => request('/friends/remove', { playerId }),
  invite: (playerId: string, code: string) => request('/friends/invite', { playerId, code }),
  dismiss: (code: string) => request('/friends/dismiss', { code }),
};

export const creations = {
  list: (gameId: string) => request<Creation[]>(`/creations?game=${encodeURIComponent(gameId)}`),
  get: (id: string) => request<Creation>(`/creations/${encodeURIComponent(id)}`),
  create: (gameId: string, name: string, data: unknown) =>
    request<Creation>('/creations', { gameId, name, data }),
  save: (id: string, name: string, data: unknown) =>
    request<Creation>(`/creations/${id}`, { name, data }),
  remove: (id: string) => request(`/creations/${id}/delete`, {}),
  /** Copies what a match was played on. */
  copyPlayed: (matchId: string, name: string) =>
    request<Creation>('/creations/played', { matchId, name }),
};

/** A creation is chosen by its id, and the server gives the room a copy. */
export type OptionChoice = boolean | number | { creation: string } | OptionData;

/** What this player saved for a larger option, such as a deck. */
export const presets = {
  list: (gameId: string, optionId: string) =>
    request<Preset[]>(
      `/presets?game=${encodeURIComponent(gameId)}&option=${encodeURIComponent(optionId)}`,
    ),
  save: (gameId: string, optionId: string, name: string, value: OptionData) =>
    request<Preset>('/presets', { gameId, optionId, name, value }),
  get: (id: string) => request<Preset>(`/presets/${encodeURIComponent(id)}`),
  /** Unlike `save`, these never replace another one with the same name. */
  create: (gameId: string, optionId: string, name: string, value: OptionData) =>
    request<Preset>('/presets/new', { gameId, optionId, name, value }),
  change: (id: string, name: string, value: OptionData) =>
    request<Preset>(`/presets/${id}`, { name, value }),
  remove: (id: string) => request(`/presets/${id}/delete`, {}),
};

export type SharedKind = 'creation' | 'preset';

/** Links to creations and presets, for others to copy them. */
export const shares = {
  start: (kind: SharedKind, id: string) => request<{ code: string }>('/shares', { kind, id }),
  stop: (kind: SharedKind, id: string) => request('/shares/stop', { kind, id }),
  open: (code: string) => request<Shared>(`/shares/${encodeURIComponent(code)}`),
  copy: (code: string) => request<{ id: string }>(`/shares/${encodeURIComponent(code)}/copy`, {}),
};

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
  setSpectators: (code: string, allowed: boolean) =>
    request(`/rooms/${code}/spectators`, { allowed }),
  setOption: (code: string, id: string, value: OptionChoice) =>
    request(`/rooms/${code}/options`, { id, value }),
  removePlayer: (code: string, playerId: string) => request(`/rooms/${code}/remove`, { playerId }),
  makeHost: (code: string, playerId: string) => request(`/rooms/${code}/host`, { playerId }),
  setReady: (code: string, ready: boolean) => request(`/rooms/${code}/ready`, { ready }),
  start: (code: string) => request(`/rooms/${code}/start`, {}),
  pause: (code: string) => request(`/rooms/${code}/pause`, {}),
  resume: (code: string) => request(`/rooms/${code}/resume`, {}),
  endPaused: (code: string) => request(`/rooms/${code}/end`, {}),
  move: (code: string, matchId: string, move: unknown) =>
    request(`/rooms/${code}/move`, { matchId, move }),
};

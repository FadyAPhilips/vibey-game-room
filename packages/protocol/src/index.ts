/** Messages shared by the web app and the server. */

import type { Animal } from '@vibey/avatars';

export interface RoomPlayer {
  id: string;
  name: string;
  /** The animal on their profile picture. */
  picture: Animal;
  online: boolean;
}

/** Something a player made for a game, such as a map. */
export interface Creation {
  id: string;
  name: string;
  data: unknown;
  /** When this version was saved. */
  savedAt: string;
}

export interface RoomView {
  /** Identifies the room in its invite link. */
  code: string;
  gameId: string;
  hostId: string;
  isPublic: boolean;
  /** These can depend on the options. */
  minPlayers: number;
  maxPlayers: number;
  /** The value of every option the game has. They can't change during a match. */
  options: Record<string, boolean | number | Creation>;
  /** Whether a match is going on. Nobody can join until it ends. */
  playing: boolean;
  /** Whether that match is paused. */
  paused: boolean;
  /** In the order they joined. */
  players: RoomPlayer[];
  /** The current or latest match, as this player may see it. Left out for anyone not in it. */
  match?: MatchView;
}

export interface MatchView {
  id: string;
  /** Everyone in the match, by seat. */
  players: { id: string; name: string; picture: Animal }[];
  /** The seat of the player receiving this. */
  seat: number;
  /** Seats that may act now. Empty while paused and once the match has ended. */
  active: number[];
  /** Seats whose turn it is. Usually the same, but some games let others act too. */
  turn: number[];
  /** What the game shows this seat. Its shape depends on the game. */
  view: unknown;
  /** Winning seats, or an empty list for a draw. Null if the game was not played to the end. */
  winners: number[] | null;
  /** Final scores by seat, for games with points that were played to the end. */
  scores: number[] | null;
  paused: boolean;
  /** Milliseconds left on the turn timer when this was sent, or null without one. */
  timeLeft: number | null;
  /** True once the match is over, including when it was ended early. */
  ended: boolean;
  /** Who ended the match early by leaving or being removed. */
  leftBy: string | null;
}

export interface RoomLists {
  /** Rooms the player has joined. */
  mine: RoomView[];
  /** Public rooms with space and someone in them. */
  open: RoomView[];
}

export interface ServerToClient {
  /** The latest state of the room being watched. */
  room: (room: RoomView) => void;
  /** The player is no longer in the room. */
  removed: () => void;
}

export interface ClientToServer {
  /** Start receiving updates for a room the player has joined. Answers false if refused. */
  watch: (code: string, answer: (ok: boolean) => void) => void;
}

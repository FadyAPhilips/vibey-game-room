/** Messages shared by the web app and the server. */

export interface RoomPlayer {
  id: string;
  name: string;
  online: boolean;
}

export interface RoomView {
  /** Identifies the room in its invite link. */
  code: string;
  gameId: string;
  hostId: string;
  isPublic: boolean;
  maxPlayers: number;
  /** In the order they joined. */
  players: RoomPlayer[];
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

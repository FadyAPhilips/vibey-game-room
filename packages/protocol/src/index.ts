/** Messages shared by the web app and the server. */

import type { Picture } from '@vibey/avatars';

export interface Person {
  id: string;
  name: string;
  /** The animal on their profile picture. */
  picture: Picture;
}

export interface RoomPlayer extends Person {
  online: boolean;
  /** Whether they said they are ready for the next match. The host shows it by starting. */
  ready: boolean;
}

/** Something a player made for a game, such as a map. */
export interface Creation {
  id: string;
  name: string;
  data: unknown;
  /** When this version was saved. */
  savedAt: string;
}

/** A map, deck or anything else that someone shared with a link. */
export interface Shared {
  gameId: string;
  /** The option it is a value for, such as a deck. Null for a creation, such as a map. */
  optionId: string | null;
  name: string;
  data: unknown;
  /** The name of whoever shared it. */
  by: string;
  /** Its id, if it belongs to the player reading this. */
  mine: string | null;
}

export interface RoomView {
  /** Identifies the room in its invite link. */
  code: string;
  gameId: string;
  hostId: string;
  isPublic: boolean;
  /** Whether the host lets people watch. Not every game can be watched. */
  allowSpectators: boolean;
  /** Who is watching now. Always empty in lists of rooms. */
  spectators: Person[];
  /** These can depend on the options. */
  minPlayers: number;
  maxPlayers: number;
  /** The value of every option the game has. They can't change during a match. */
  options: Record<string, boolean | number | Creation | Record<string, unknown>>;
  /** Whether a match is going on. Nobody can join until it ends. */
  playing: boolean;
  /** Whether that match is paused. */
  paused: boolean;
  /** In the order they joined. */
  players: RoomPlayer[];
  /** The current or latest match, as this player may see it. Left out for anyone who is neither in it nor watching. */
  match?: MatchView;
}

export interface MatchView {
  id: string;
  /** Everyone in the match, by seat. */
  players: Person[];
  /** The seat of the player receiving this, or SPECTATOR for someone watching. */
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
  /** Seconds added to this turn so far. */
  bonusTime: number;
  /** True once the match is over, including when it was ended early. */
  ended: boolean;
  /** Who ended the match early by leaving or being removed. */
  leftBy: string | null;
}

/** What a player wrote during a match. */
export interface ChatMessage {
  id: number;
  matchId: string;
  playerId: string;
  text: string;
  /** The latest entry in the game log when it was written, to show it in the right place. */
  after: number;
}

export interface RoomLists {
  /** Rooms the player has joined. */
  mine: RoomView[];
  /** Public rooms with space and someone in them. */
  open: RoomView[];
  /** Public rooms with a match that this player can watch. */
  watchable: RoomView[];
}

/** How the player reading this stands with someone. */
export type Relation = 'self' | 'friends' | 'sent' | 'received' | 'none';

export interface Invitation {
  /** The room to join. */
  code: string;
  gameId: string;
  from: Person;
}

/** Everything about a player's friends. */
export interface FriendsView {
  /** Identifies the player in their own friend link. */
  linkCode: string;
  friends: Person[];
  /** Requests waiting for this player's answer. */
  received: Person[];
  /** Requests waiting for someone else's answer. */
  sent: Person[];
  /** People from recent matches who are none of the above. */
  recent: Person[];
  invitations: Invitation[];
}

/** Unfinished matches count for nobody. Someone can also leave a match that others finish. */
export type Outcome = 'won' | 'lost' | 'draw' | 'unfinished' | 'left';

export interface PastMatch {
  id: string;
  gameId: string;
  endedAt: string;
  /** For the player whose history this is. */
  outcome: Outcome;
  /** The winners first, then by score. */
  players: (Person & { outcome: Outcome; score: number | null })[];
  /** Who ended it early by leaving, if anyone did. */
  leftBy: string | null;
  /** Whether the player reading this can copy what it was played on, such as the map. */
  canCopy: boolean;
}

export interface GameRecord {
  gameId: string;
  played: number;
  won: number;
  drawn: number;
  /** Null for games without points. */
  score: { best: number; average: number } | null;
  stats: { name: string; value: number }[];
}

/** Finished matches that both players were in. */
export interface HeadToHead {
  gameId: string;
  played: number;
  /** Wins of the player reading this, and of the player whose profile it is. */
  mine: number;
  theirs: number;
}

export interface Profile extends Person {
  relation: Relation;
  /** Null for people who are neither friends nor have played together. */
  details: { joinedAt: string; games: GameRecord[]; together: HeadToHead[] } | null;
}

export interface MatchHistory {
  /** Latest first. */
  matches: PastMatch[];
  hasMore: boolean;
}

export interface ServerToClient {
  /** Something about this player's friends or invitations changed. */
  friends: () => void;
  /** The latest state of the room being watched. */
  room: (room: RoomView) => void;
  /** Everything written so far, after opening the room, and then each new message. */
  chat: (messages: ChatMessage[], isAll: boolean) => void;
  /** The player is no longer in the room, or may no longer watch it. */
  removed: () => void;
}

export interface ClientToServer {
  /** Start receiving updates for a room the player has joined. Answers false if refused. */
  watch: (code: string, answer: (ok: boolean) => void) => void;
  /** The same for someone who only watches the match. */
  spectate: (code: string, answer: (ok: boolean) => void) => void;
  /** Writes in the chat of the room being played in. Answers with what went wrong, if anything. */
  say: (
    message: Pick<ChatMessage, 'matchId' | 'text' | 'after'>,
    answer: (problem: string | null) => void,
  ) => void;
}

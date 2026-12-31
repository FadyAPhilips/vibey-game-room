import type { Picture } from '@vibey/avatars';
import type { GameOption, Options } from './options.ts';

export * from './options.ts';

/** The seat of someone who only watches. No player has it, so nothing on the table is theirs. */
export const SPECTATOR = -1;

/** What the launcher and lobby need to know about a game, before any match starts. */
export interface GameInfo {
  /** Used in URLs and saved matches, so never change it once released. */
  id: string;
  name: string;
  description: string;
  /** The fewest and most the game can ever take. */
  minPlayers: number;
  maxPlayers: number;
  /** For games where these depend on what the host chose, such as the map. */
  playersFor?(options: Options): PlayerLimits;
  /** What the host can choose before a match, in the order to show it. */
  options?: GameOption[];
  /** For games that players can make things for, such as maps. */
  creations?: CreationKind;
  /** For games with points where fewer are better. */
  lowestScoreWins?: boolean;
  /**
   * Whether people can watch. If so, `viewFor` and the board must work for the seat SPECTATOR, with
   * nothing in that view that is hidden from any player.
   */
  spectators?: boolean;
  /** What profiles show about this game, besides wins and scores. Never change an id once released. */
  stats?: StatInfo[];
}

export interface StatInfo {
  id: string;
  name: string;
  /** Whether a profile adds up every match, or shows the best one. */
  show: 'total' | 'best';
}

export interface CreationKind<Data = unknown> {
  /** What to call one, such as "map". */
  name: string;
  /** What the editor starts with. */
  blank: Data;
  /** Turns whatever the browser sent into clean data, or undefined if it can't be read. */
  parse(input: unknown): Data | undefined;
  /** Why it can't be used in a match yet. Empty when it can. */
  problems(data: Data): string[];
}

/** What a game's editor component receives. */
export interface EditorProps<Data = unknown> {
  data: Data;
  disabled: boolean;
  onChange: (change: (data: Data) => Data) => void;
}

export interface PlayerLimits {
  min: number;
  max: number;
}

export const playerLimits = (game: GameInfo, options: Options): PlayerLimits =>
  game.playersFor?.(options) ?? { min: game.minPlayers, max: game.maxPlayers };

/** Every random choice in a game goes through this, so it happens on the server and tests can fix it. */
export interface Random {
  /** A whole number from 0 up to, but not including, max. */
  int(max: number): number;
  shuffle<T>(items: readonly T[]): T[];
}

export function createRandom(int: (max: number) => number): Random {
  return {
    int,
    shuffle(items) {
      const left = [...items];
      const shuffled: typeof left = [];
      while (left.length > 0) shuffled.push(...left.splice(int(left.length), 1));
      return shuffled;
    },
  };
}

/**
 * The rules of one game. Players are known only by seat: 0, 1, 2 and so on.
 *
 * State is saved as JSON after every move, so it must hold everything needed to continue, and only
 * plain data. Use null instead of undefined.
 */
export interface Game<State = unknown, Move = unknown, View = unknown> extends GameInfo {
  /** Increase this when a rules update changes the saved state or how a match plays. */
  version: number;
  /** `options` has a valid value for every option. Keep what the rules need in the state. */
  setup(playerCount: number, random: Random, options: Options): State;
  /**
   * Converts the state of a match saved by an older version of the rules, without changing the old
   * one. Needed once an update can't load such a match as it is.
   */
  upgrade?(state: unknown, version: number): State;
  /** Seats that may act now. More than one when players choose at the same time. */
  active(state: State): number[];
  /**
   * For games where players may also act out of turn: whose turn it is. Everyone sees this. Without
   * it, whoever may act is taken to be on their turn.
   */
  turn?(state: State): number[];
  /** Turns whatever the browser sent into a move, or undefined if it is not one. */
  parseMove(input: unknown): Move | undefined;
  /** Returns the new state without changing the old one. Throws IllegalMove if the rules forbid it. */
  applyMove(state: State, seat: number, move: Move, random: Random): State;
  /**
   * For games that carry on when someone leaves: takes this seat out of the game, without changing
   * the old state. The others keep their seat numbers. Once one player is left, they win. Without
   * it, the match ends when someone leaves.
   */
  leave?(state: State, seat: number, random: Random): State;
  /** What this seat is allowed to see. Anything hidden from them must be left out. */
  viewFor(state: State, seat: number): View;
  /** Null until the game is over. Several winners share the win; none means a draw. */
  winners(state: State): number[] | null;
  /** For games with points: everyone's final score, by seat. Null if this match had none. */
  scores?(state: State): number[] | null;
  /** The game's stats once it is over, by seat. Leave out any that this match didn't keep. */
  statsFor?(state: State): Record<string, number>[];
  /**
   * For games with `creations`: what this match was played on, for players to copy afterwards.
   * `options` is what the host chose.
   */
  creationFrom?(state: State, options: Options): unknown;
  /**
   * For games with a turn timer. What is being timed now: the last one runs, and any before it wait.
   * A countdown carries on for as long as its id is listed. Empty when nothing is timed.
   */
  countdowns?(state: State): Countdown[];
  /**
   * Moves the game on when a countdown reaches zero, without changing the old state. It must finish
   * that countdown or start another, or time would be up again at once.
   */
  timeUp?(state: State, random: Random): State;
}

export interface Countdown {
  id: string;
  seconds: number;
  /** Seconds added to it so far, for games where actions give more time. It never goes down. */
  bonus?: number;
}

/** A move the rules forbid. The player sees the message. */
export class IllegalMove extends Error {}

/** Checks a move from a player and applies it. */
export function playMove<State, Move>(
  game: Game<State, Move>,
  state: State,
  seat: number,
  input: unknown,
  random: Random,
): State {
  if (game.winners(state)) throw new IllegalMove('This match is over.');
  if (!game.active(state).includes(seat)) throw new IllegalMove("It isn't your turn.");
  const move = game.parseMove(input);
  if (move === undefined) throw new IllegalMove("That isn't a valid move.");
  return game.applyMove(state, seat, move, random);
}

/** What a game's board component receives. */
export interface BoardProps<View = unknown, Move = unknown> {
  view: View;
  /** The seat of the player looking at the board, or SPECTATOR in games that people can watch. */
  seat: number;
  /** Everyone's names, by seat. */
  players: string[];
  /** Everyone's profile pictures, by seat. `Avatar` in @vibey/avatars draws them. */
  pictures: Picture[];
  /** What is going on, such as "Your turn". The board shows it as a heading with role status. */
  status: string;
  /** Whether this player may act now. */
  canAct: boolean;
  /** Whether the game log shows, beside the board unless it draws its own. */
  showLog: boolean;
  play: (move: Move) => void;
  /** For boards that draw their own log, which the chat is in. */
  chat: BoardChat;
  /** Does nothing while the player has sound off. */
  playSound: (sound: Sound) => void;
}

export interface BoardChat {
  /** Oldest first. */
  messages: { id: number; seat: number; text: string; after: number }[];
  /** People watching can only read. */
  canWrite: boolean;
  /** `after` is the latest log entry, so that the message stays below it. False if it failed. */
  send: (text: string, after: number) => Promise<boolean>;
  /** Why the last message wasn't sent. */
  problem: string;
}

/** Notes played together or after each other. */
export type Sound = {
  wave: 'sine' | 'triangle' | 'square' | 'noise';
  /** Pitch in hertz, gliding to another if `to` is given. */
  from: number;
  to?: number;
  /** Both in seconds. */
  at?: number;
  length: number;
  volume?: number;
}[];

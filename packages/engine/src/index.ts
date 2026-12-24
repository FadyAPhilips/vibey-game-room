/** What the launcher and lobby need to know about a game, before any match starts. */
export interface GameInfo {
  /** Used in URLs and saved matches, so never change it once released. */
  id: string;
  name: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
}

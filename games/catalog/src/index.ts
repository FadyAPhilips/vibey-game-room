import { dibs } from '@vibey/dibs';
import type { Game } from '@vibey/engine';
import { moja } from '@vibey/moja';
import { sheepForBrick } from '@vibey/sheep-for-brick';
import { ticTacToe } from '@vibey/tic-tac-toe';
import { trix } from '@vibey/trix';

/** Every game people can play. Add new games here, and their boards in ui.ts. */
export const games: Game[] = [sheepForBrick, moja, dibs, trix, ticTacToe];

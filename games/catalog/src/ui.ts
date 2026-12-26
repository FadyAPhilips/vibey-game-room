import type { BoardProps } from '@vibey/engine';
import { Board as SheepForBrickBoard } from '@vibey/sheep-for-brick/ui';
import { Board as TicTacToeBoard } from '@vibey/tic-tac-toe/ui';
import type { ComponentType } from 'react';

/** The board for each game, by game id. Kept apart from the rules, which the server also loads. */
export const boards: Record<string, ComponentType<BoardProps>> = {
  'sheep-for-brick': SheepForBrickBoard as ComponentType<BoardProps>,
  'tic-tac-toe': TicTacToeBoard as ComponentType<BoardProps>,
};

/** Games whose board can show a log, so the room offers a button for it. */
export const gamesWithLog = ['sheep-for-brick'];

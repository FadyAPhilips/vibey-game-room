import type { BoardProps, Options } from '@vibey/engine';
import { MapPreview } from '@vibey/sheep-for-brick/preview';
import { Board as SheepForBrickBoard } from '@vibey/sheep-for-brick/ui';
import { Board as TicTacToeBoard } from '@vibey/tic-tac-toe/ui';
import type { ComponentType } from 'react';

/** The board for each game, by game id. Kept apart from the rules, which the server also loads. */
export const boards: Record<string, ComponentType<BoardProps>> = {
  'sheep-for-brick': SheepForBrickBoard as ComponentType<BoardProps>,
  'tic-tac-toe': TicTacToeBoard as ComponentType<BoardProps>,
};

/** For games with something to see on the setup screen, such as the chosen map. */
export const previews: Record<string, ComponentType<{ options: Options }>> = {
  'sheep-for-brick': MapPreview,
};

/** Games whose board can show a log, so the room offers a button for it. */
export const gamesWithLog = ['sheep-for-brick'];

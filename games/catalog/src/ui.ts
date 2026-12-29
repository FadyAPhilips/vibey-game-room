import type { BoardProps, EditorProps, OptionControlProps, Options } from '@vibey/engine';
import { Board as MojaBoard } from '@vibey/moja/ui';
import { DeckMenu } from '@vibey/sheep-for-brick/deck';
import { MapEditor } from '@vibey/sheep-for-brick/editor';
import { MapPreview } from '@vibey/sheep-for-brick/preview';
import { Summary } from '@vibey/sheep-for-brick/summary';
import { Board as SheepForBrickBoard } from '@vibey/sheep-for-brick/ui';
import { Board as TicTacToeBoard } from '@vibey/tic-tac-toe/ui';
import { Board as TrixBoard } from '@vibey/trix/ui';
import type { ComponentType } from 'react';

/** The board for each game, by game id. Kept apart from the rules, which the server also loads. */
export const boards: Record<string, ComponentType<BoardProps>> = {
  moja: MojaBoard as ComponentType<BoardProps>,
  'sheep-for-brick': SheepForBrickBoard as ComponentType<BoardProps>,
  'tic-tac-toe': TicTacToeBoard as ComponentType<BoardProps>,
  trix: TrixBoard as ComponentType<BoardProps>,
};

/** For games with something to see on the setup screen, such as the chosen map. */
export const previews: Record<string, ComponentType<{ options: Options }>> = {
  'sheep-for-brick': MapPreview,
};

/** The controls for larger options, by game and option id. */
export const controls: Record<string, Record<string, ComponentType<OptionControlProps>>> = {
  'sheep-for-brick': { deck: DeckMenu },
};

/** For games that show how the match went, once someone has won. */
export const summaries: Record<string, ComponentType<{ view: unknown; players: string[] }>> = {
  'sheep-for-brick': Summary as ComponentType<{ view: unknown; players: string[] }>,
};

/** For games with something to make, such as maps. */
export const editors: Record<string, ComponentType<EditorProps>> = {
  'sheep-for-brick': MapEditor as ComponentType<EditorProps>,
};

/** Games whose board can show a log, so the room offers a button for it. */
export const gamesWithLog = ['sheep-for-brick'];

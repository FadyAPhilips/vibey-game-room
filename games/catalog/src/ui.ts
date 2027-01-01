import { logLines as dibsLog } from '@vibey/dibs/log';
import { Summary as DibsSummary } from '@vibey/dibs/summary';
import { Board as DibsBoard } from '@vibey/dibs/ui';
import type { BoardProps, EditorProps, OptionControlProps, Options } from '@vibey/engine';
import { logLines as mojaLog } from '@vibey/moja/log';
import { Board as MojaBoard } from '@vibey/moja/ui';
import { DeckMenu } from '@vibey/sheep-for-brick/deck';
import { MapEditor } from '@vibey/sheep-for-brick/editor';
import { MapPreview } from '@vibey/sheep-for-brick/preview';
import { Summary } from '@vibey/sheep-for-brick/summary';
import { Board as SheepForBrickBoard } from '@vibey/sheep-for-brick/ui';
import { logLines as ticTacToeLog } from '@vibey/tic-tac-toe/log';
import { Board as TicTacToeBoard } from '@vibey/tic-tac-toe/ui';
import { logLines as trixLog } from '@vibey/trix/log';
import { Board as TrixBoard } from '@vibey/trix/ui';
import type { ComponentType } from 'react';

/** The board for each game, by game id. Kept apart from the rules, which the server also loads. */
export const boards: Record<string, ComponentType<BoardProps>> = {
  dibs: DibsBoard as ComponentType<BoardProps>,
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
  dibs: DibsSummary as ComponentType<{ view: unknown; players: string[] }>,
  'sheep-for-brick': Summary as ComponentType<{ view: unknown; players: string[] }>,
};

/** For games with something to make, such as maps. */
export const editors: Record<string, ComponentType<EditorProps>> = {
  'sheep-for-brick': MapEditor as ComponentType<EditorProps>,
};

type LogLines = (
  view: unknown,
  nameFor: (seat: number) => string,
) => { id: number; text: string }[];

/** What the log shows beside the board, oldest first. Boards that aren't here draw their own. */
export const logs: Record<string, LogLines> = {
  dibs: dibsLog as LogLines,
  moja: mojaLog as LogLines,
  'tic-tac-toe': ticTacToeLog as LogLines,
  trix: trixLog as LogLines,
};

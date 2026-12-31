import { controls, editors, previews } from '@vibey/catalog/ui';
import {
  type EditorProps,
  type GameInfo,
  type OptionData,
  type Options,
  readOptions,
} from '@vibey/engine';
import type { ReactNode } from 'react';
import { creations, presets, type SharedKind } from './api.ts';

/** One thing on a shelf. */
export interface Item {
  id: string;
  name: string;
  data: unknown;
}

/**
 * Everything of one kind that a player keeps for a game. Maps and decks are stored in different
 * ways, but players list, edit and share them on the same pages.
 */
export interface Shelf {
  /** Where its page is. */
  path: string;
  /** What to call one, such as "map". */
  noun: string;
  kind: SharedKind;
  blank: unknown;
  /** Null for a kind that is always finished. */
  isFinished: ((data: unknown) => boolean) | null;
  list: () => Promise<Item[]>;
  get: (id: string) => Promise<Item>;
  create: (name: string, data: unknown) => Promise<Item>;
  save: (id: string, name: string, data: unknown) => Promise<Item>;
  remove: (id: string) => Promise<unknown>;
  editor: (props: EditorProps) => ReactNode;
  /** Shows one without changing it. */
  preview: (item: Pick<Item, 'name' | 'data'>) => ReactNode;
}

/** What players made for the game, such as maps. */
export function madeShelf(game: GameInfo): Shelf | undefined {
  const kind = game.creations;
  const option = game.options?.find((one) => one.type === 'choice' && one.creations);
  const Editor = editors[game.id];
  const Preview = previews[game.id];
  if (!kind) return;
  const isFinished = (data: unknown) => kind.problems(data).length === 0;
  return {
    path: `/games/${game.id}/creations`,
    noun: kind.name,
    kind: 'creation',
    blank: kind.blank,
    isFinished,
    list: () => creations.list(game.id),
    get: creations.get,
    create: (name, data) => creations.create(game.id, name, data),
    save: creations.save,
    remove: creations.remove,
    editor: (props) => Editor && <Editor {...props} />,
    preview: ({ name, data }) =>
      Preview && option && isFinished(data) ? (
        <Preview options={{ [option.id]: { id: '', name, data, savedAt: '' } }} />
      ) : null,
  };
}

/** What players saved for one of the game's larger options, such as decks. */
export function savedShelf(game: GameInfo, optionId: string | undefined): Shelf | undefined {
  const option = game.options?.find(({ id }) => id === optionId);
  const Control = controls[game.id]?.[optionId ?? ''];
  if (option?.type !== 'data' || !Control) return;
  const { id: key, settle } = option;
  // As in a new room, for whatever it takes from the other options.
  const optionsWith = (value: OptionData): Options => ({
    ...readOptions(game.options),
    [key]: value,
  });
  const toItem = ({ id, name, value }: { id: string; name: string; value: OptionData }): Item => ({
    id,
    name,
    data: value,
  });
  const settled = (data: unknown) => {
    const value = data as OptionData;
    return settle?.(value, optionsWith(value)) ?? value;
  };
  const show = (data: unknown, props?: EditorProps) => (
    <div className="setup">
      <Control
        value={data as OptionData}
        options={optionsWith(data as OptionData)}
        canEdit={props !== undefined}
        disabled={props?.disabled ?? false}
        onChange={(value) => props?.onChange(() => value)}
      />
    </div>
  );
  return {
    path: `/games/${game.id}/saved/${key}`,
    noun: option.noun,
    kind: 'preset',
    blank: option.default,
    isFinished: null,
    list: async () => (await presets.list(game.id, key)).map(toItem),
    get: async (id) => toItem(await presets.get(id)),
    create: async (name, data) => toItem(await presets.create(game.id, key, name, settled(data))),
    save: async (id, name, data) => toItem(await presets.change(id, name, settled(data))),
    remove: presets.remove,
    editor: (props) => show(props.data, props),
    preview: ({ name, data }) => (
      <>
        <h2>{name}</h2>
        {show(data)}
      </>
    ),
  };
}

export const shelvesOf = (game: GameInfo) =>
  [madeShelf(game), ...(game.options ?? []).map(({ id }) => savedShelf(game, id))].filter(
    (shelf) => shelf !== undefined,
  );

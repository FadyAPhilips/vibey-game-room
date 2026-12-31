import { controls } from '@vibey/catalog/ui';
import type { GameOption, OptionData, Options } from '@vibey/engine';
import { useCallback } from 'react';
import { presets } from '../api.ts';
import { useAction } from './useAction.ts';
import { useSaved } from './useSaved.ts';

/** An option with a control of its own, and what this player saved for it. */
export function DataOption({
  gameId,
  option,
  options,
  canEdit,
  disabled,
  onChange,
}: {
  gameId: string;
  option: Extract<GameOption, { type: 'data' }>;
  options: Options;
  canEdit: boolean;
  disabled: boolean;
  onChange: (value: OptionData) => void;
}) {
  const load = useCallback(() => presets.list(gameId, option.id), [gameId, option.id]);
  const { list = [], error: loadError, refresh } = useSaved(load, canEdit);
  const { error, run } = useAction();
  const change = (request: () => Promise<unknown>) =>
    run(async () => {
      await request();
      await refresh();
    });
  function save(name: string, value: OptionData) {
    const settled = option.settle?.(value, options) ?? value;
    change(() => presets.save(gameId, option.id, name, settled));
    onChange(settled);
  }

  const Control = controls[gameId]?.[option.id];
  if (!Control) return null;
  return (
    <>
      <Control
        value={options[option.id] as OptionData}
        options={options}
        canEdit={canEdit}
        disabled={disabled}
        onChange={onChange}
        library={{
          presets: list,
          onSave: save,
          onRemove: (id) => change(() => presets.remove(id)),
        }}
      />
      {canEdit && (
        // In a new tab, because leaving the room could hand it to another host.
        <a href={`/games/${gameId}/saved/${option.id}`} target="_blank" rel="noreferrer">
          Make, edit or share {option.noun}s
        </a>
      )}
      {(error || loadError) && <p role="alert">{error || loadError}</p>}
    </>
  );
}

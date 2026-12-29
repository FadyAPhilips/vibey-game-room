import { controls } from '@vibey/catalog/ui';
import type { GameOption, OptionData, Options, Preset } from '@vibey/engine';
import { useCallback, useEffect, useState } from 'react';
import { messageFrom, presets } from '../api.ts';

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
  option: GameOption;
  options: Options;
  canEdit: boolean;
  disabled: boolean;
  onChange: (value: OptionData) => void;
}) {
  const [saved, setSaved] = useState<Preset[]>([]);
  const [error, setError] = useState('');
  const run = useCallback(
    async (change?: () => Promise<unknown>) => {
      try {
        await change?.();
        setSaved(await presets.list(gameId, option.id));
        setError('');
      } catch (cause) {
        setError(messageFrom(cause));
      }
    },
    [gameId, option.id],
  );
  useEffect(() => {
    if (canEdit) run();
  }, [canEdit, run]);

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
        presets={saved}
        onSave={(name, value) => run(() => presets.save(gameId, option.id, name, value))}
        onRemove={(id) => run(() => presets.remove(id))}
      />
      {error && <p role="alert">{error}</p>}
    </>
  );
}

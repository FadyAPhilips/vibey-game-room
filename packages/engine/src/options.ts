/** Something the host can choose before a match. Each game lists its own. */
export type GameOption = {
  /** Used in saved rooms, so never change it once released. */
  id: string;
  name: string;
  description: string;
} & (
  | { type: 'switch'; default: boolean }
  | { type: 'number'; default: number; min: number; max: number }
  | { type: 'choice'; default: number; choices: { value: number; label: string }[] }
);

/** The chosen value of every option, by id. */
export type Options = Record<string, boolean | number>;

export function isValidOption(option: GameOption, value: unknown): value is boolean | number {
  if (option.type === 'switch') return typeof value === 'boolean';
  if (option.type === 'choice') return option.choices.some((choice) => choice.value === value);
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= option.min &&
    value <= option.max
  );
}

/**
 * Fills in the default for anything not chosen, and for saved choices that are no longer valid
 * because the game has changed since.
 */
export function readOptions(options: GameOption[] = [], saved: Partial<Options> = {}): Options {
  return Object.fromEntries(
    options.map((option) => {
      const value = saved[option.id];
      return [option.id, isValidOption(option, value) ? value : option.default];
    }),
  );
}
